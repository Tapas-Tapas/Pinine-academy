"""Files on Cloudinary: readable upload names, which files the site still uses, and removing the rest.

A file is identified by a "ref": (resource_type, public_id), e.g. ("image", "pinene/covers/biology-k3f9a2").
Only files under this site's folder (CLOUDINARY_FOLDER, "pinene" by default) are ever deleted, so anything
else in the Cloudinary account is left alone. Give your computer its own folder (e.g. pinene-dev) if it shares
the account with the live site: each side treats files the other uses as unused.
"""
import hashlib
import logging
import re
import secrets
import string
import time
from urllib.parse import unquote, urlparse

import requests
from django.conf import settings
from django.db import transaction
from django.utils.text import slugify

log = logging.getLogger("cloudinary")

RESOURCE_TYPES = ("image", "raw", "video")
URL_RE = re.compile(r"https://res\.cloudinary\.com/[^\s\"'()<>\]]+")
_VERSION = re.compile(r"^v\d+$")


def prefix() -> str:
    """The folder all of this site's uploads live under, with a trailing slash."""
    return settings.CLOUDINARY_FOLDER.strip("/") + "/"


def folder(kind_folder: str) -> str:
    return prefix() + kind_folder


def config():
    """(cloud_name, api_key, api_secret), or None when Cloudinary is not set up."""
    if not settings.CLOUDINARY_URL:
        return None
    u = urlparse(settings.CLOUDINARY_URL)
    if not (u.hostname and u.username and u.password):
        return None
    return u.hostname, u.username, u.password


def sign(params: dict, secret: str) -> str:
    to_sign = "&".join(f"{k}={params[k]}" for k in sorted(params)) + secret
    return hashlib.sha1(to_sign.encode()).hexdigest()


def upload_name(label: str) -> str:
    """A readable file name with a short random ending, e.g. "sneha-mohanty-k3f9a2".
    The ending keeps two uploads with the same label from overwriting each other."""
    slug = slugify(str(label or ""))[:40].strip("-")
    tail = "".join(secrets.choice(string.ascii_lowercase + string.digits) for _ in range(6))
    return f"{slug}-{tail}" if slug else tail


# ---------- refs --------------------------------------------------------------------------
def image_ref(public_id):
    public_id = str(public_id or "")
    return ("image", public_id) if public_id.startswith(prefix()) else None


def ref_from_url(url):
    """The ref of one of our uploads from its delivery URL, or None for anything else."""
    p = urlparse(str(url or ""))
    if p.scheme != "https" or p.hostname != "res.cloudinary.com":
        return None
    parts = [unquote(s) for s in p.path.split("/") if s]
    if len(parts) < 4 or parts[1] not in RESOURCE_TYPES or parts[2] != "upload":
        return None
    cfg = config()
    if cfg and parts[0] != cfg[0]:
        return None  # another Cloudinary account
    rest = parts[3:]
    versions = [i for i, s in enumerate(rest) if _VERSION.match(s)]
    if versions:
        rest = rest[versions[0] + 1:]
    public_id = "/".join(rest)
    if parts[1] != "raw":  # images and videos are delivered with an extension that isn't part of the id
        public_id = re.sub(r"\.[A-Za-z0-9]+$", "", public_id)
    return (parts[1], public_id) if public_id.startswith(prefix()) else None


def refs_in_text(text):
    return {r for r in (ref_from_url(m.rstrip(".,;:!?")) for m in URL_RE.findall(str(text or ""))) if r}


def refs_of(obj) -> set:
    """Every Cloudinary file one record points at: its photo fields and any links in its text."""
    from books.models import Book
    from exams.models import Exam, Question
    from notices.models import Notice

    from .models import TeamMember, WeeklyTopper

    found = set()
    if isinstance(obj, Book):
        found |= {image_ref(obj.cover_public_id), ref_from_url(obj.cover_url)} | refs_in_text(obj.description)
    elif isinstance(obj, (TeamMember, WeeklyTopper)):
        found |= {image_ref(obj.photo_public_id), ref_from_url(obj.photo_url)}
    elif isinstance(obj, Notice):
        found |= {ref_from_url(obj.image_url), ref_from_url(obj.attachment_url)} | refs_in_text(obj.body)
    elif isinstance(obj, Question):
        found |= {ref_from_url(obj.image_url)} | refs_in_text(obj.text)
        for o in obj.options or []:
            found |= refs_in_text(o.get("text") if isinstance(o, dict) else o)
        key = getattr(obj, "key", None)  # a question saved without its answer key has none
        if key is not None:
            found |= refs_in_text(key.solution)
    elif isinstance(obj, Exam):
        found |= refs_in_text(obj.instructions)
    found.discard(None)
    return found


def in_use() -> set:
    """Every file any record on the site points at."""
    from books.models import Book
    from exams.models import Exam, Question
    from notices.models import Notice

    from .models import TeamMember, WeeklyTopper

    used = set()
    for qs in (Book.objects.all(), TeamMember.objects.all(), WeeklyTopper.objects.all(), Notice.objects.all(),
               Exam.objects.all(), Question.objects.select_related("key")):
        for obj in qs.iterator(chunk_size=500):
            used |= refs_of(obj)
    return used


# ---------- removing files ----------------------------------------------------------------
def release(refs) -> None:
    """After the current transaction commits, delete these files unless some record still uses them."""
    refs = {r for r in refs if r and r[1].startswith(prefix())}
    if refs and config():
        transaction.on_commit(lambda: _release_now(refs))


def _release_now(refs):
    try:
        unused = refs - in_use()
    except Exception:  # never risk deleting a file in use; the nightly cleanup will try again
        log.exception("could not check which Cloudinary files are in use")
        return
    for ref in unused:
        destroy(ref)


def destroy(ref) -> bool:
    """Delete one file. Best effort: failures are logged, not raised, because the database
    change has already happened; the nightly cleanup picks up anything left behind."""
    cfg = config()
    rtype, public_id = ref
    if not cfg or not public_id.startswith(prefix()):
        return False
    cloud, key, secret = cfg
    params = {"invalidate": "true", "public_id": public_id, "timestamp": int(time.time())}
    try:
        r = requests.post(f"https://api.cloudinary.com/v1_1/{cloud}/{rtype}/destroy",
                          data={**params, "api_key": key, "signature": sign(params, secret)}, timeout=10)
        ok = r.ok and r.json().get("result") in ("ok", "not found")
    except (requests.RequestException, ValueError):
        ok = False
    if ok:
        log.info("cloudinary file removed", extra={"public_id": public_id})
    else:
        log.warning("cloudinary file not removed", extra={"public_id": public_id})
    return ok


# ---------- admin API (used by the nightly cleanup) ---------------------------------------
def list_files(rtype: str) -> list:
    """Every file of this type under prefix(): [{"public_id", "created_at"}]. Raises on any failure,
    so the cleanup never acts on a partial list."""
    cloud, key, secret = config()
    files, cursor = [], None
    while True:
        params = {"prefix": prefix(), "max_results": 500, **({"next_cursor": cursor} if cursor else {})}
        r = requests.get(f"https://api.cloudinary.com/v1_1/{cloud}/resources/{rtype}/upload",
                         params=params, auth=(key, secret), timeout=30)
        r.raise_for_status()
        body = r.json()
        files += [{"public_id": f["public_id"], "created_at": f["created_at"]} for f in body.get("resources", [])]
        cursor = body.get("next_cursor")
        if not cursor:
            return files


def delete_files(rtype: str, public_ids: list) -> int:
    """Delete up to 100 files per request. Returns how many Cloudinary reports deleted."""
    cloud, key, secret = config()
    ids = [p for p in public_ids if p.startswith(prefix())]
    done = 0
    for i in range(0, len(ids), 100):
        r = requests.delete(f"https://api.cloudinary.com/v1_1/{cloud}/resources/{rtype}/upload",
                            params=[("public_ids[]", p) for p in ids[i:i + 100]] + [("invalidate", "true")],
                            auth=(key, secret), timeout=30)
        r.raise_for_status()
        done += sum(1 for v in r.json().get("deleted", {}).values() if v in ("deleted", "not_found"))
    return done
