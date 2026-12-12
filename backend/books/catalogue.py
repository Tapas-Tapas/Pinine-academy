"""The Pinene Academy book list, from the printed cover files.

Modules are sold in sets that share one cover design: a JEE subject is two books (Class 11 =
modules 1–4, Class 12 = modules 5–8), a NEET subject is two books (1–5 and 6–10), and each
Class 9 and Class 10 foundation subject is one book of 2 modules (Physics 1–2, Chemistry 3–4,
Biology 5–6, Mathematics 7–8, Social Science 10–11; the printed module 9 cover is not used). A set's cover is its first module's cover, kept in
public/books/covers/<slug>.webp.

Prices here are starting values only: `load_books` uses them when it first creates a book and never
overwrites a price, stock level or cover that an admin has changed since.
"""
from .models import module_label

COVERS = "/books/covers"

# Starting prices (₹) per module, per series kind; a set costs this times its modules.
# Change them in Admin → Books.
PRICES = {
    "foundation": (299, 349),
    "board": (349, 399),
    "jee": (399, 449),
    "neet": (399, 449),
}

ROMAN = {9: "IX", 10: "X", 11: "XI", 12: "XII"}

# Colours of the printed covers, used for drawn covers and the module map on the site.
COLORS = {
    "Physics": "#0A84CF",
    "Chemistry": "#E0101B",
    "Mathematics": "#A3147F",
    "Biology": "#0B6B2F",
    "Social Science": "#7B6BB5",
    "Mental Ability": "#5B4E8C",
    "Social Studies": "#B8862E",
}

FOUNDATION = [("Physics", 1, 2), ("Chemistry", 3, 4), ("Biology", 5, 6), ("Mathematics", 7, 8), ("Social Science", 10, 11)]
EXAMS = [
    ("jee", "JEE Main and Advanced", ["Physics", "Chemistry", "Mathematics"], 8),
    ("neet", "NEET", ["Physics", "Chemistry", "Biology"], 10),
]


def _slug(text):
    return text.lower().replace(" ", "-")


def _book(*, slug, title, series, first, last=None, category, cls, subject, useful_for, kind, subtitle,
          cover=True, description=""):
    per, per_mrp = PRICES[kind]
    count = (last or first) - first + 1
    return {
        "slug": slug,
        "title": title,
        "series": series,
        "module": first,
        "module_to": last if last and last > first else None,
        "category": category,
        "class_level": f"Class {cls}",
        "subject": subject,
        "useful_for": useful_for,
        "subtitle": subtitle,
        "description": description,
        "price": per * count,
        "mrp": per_mrp * count,
        "cover_url": f"{COVERS}/{slug}.webp" if cover else "",
        "cover_color": COLORS.get(subject, "#161A47"),
        "author": "Pinene Academy, New Delhi",
    }


def catalogue():
    books = []

    # Class 9 and 10 foundation: one book of 2 modules per subject.
    foundation_total = sum(last - first + 1 for _, first, last in FOUNDATION)
    for cls in (9, 10):
        for subject, first, last in FOUNDATION:
            mods = module_label(first, last)
            books.append(_book(
                slug=f"class-{cls}-foundation-{_slug(subject)}-modules-{first}-{last}",
                title=f"Class {cls} {subject}", series=f"Class {cls} Foundation", first=first, last=last,
                category="class_9_10", cls=cls, subject=subject, useful_for=f"Class {cls} · IIT-JEE and NEET foundation",
                kind="foundation", subtitle=f"Std. {ROMAN[cls]} · {mods}",
                description=f"{mods} of the {foundation_total}-module Class {cls} foundation set: {subject.lower()} for school exams, "
                            "written to build the base for IIT-JEE and NEET.",
            ))

    # Mental ability: from the earlier foundation covers; no new cover file, so it stays on its own.
    for cls, slug in ((9, "class-9-mental-ability-module-5"), (10, "class-10-mental-ability-module-5")):
        books.append(_book(
            slug=slug, title=f"Class {cls} Mental Ability", series=f"Class {cls} Mental Ability", first=1,
            category="class_9_10", cls=cls, subject="Mental Ability", useful_for=f"Class {cls} · Olympiads and NTSE",
            kind="foundation", subtitle=f"Std. {ROMAN[cls]}", cover=cls == 9,
            description=f"Mental ability and reasoning practice for Class {cls}.",
        ))
    books.append(_book(
        slug="class-9-social-studies-module-1", title="Class 9 Social Studies", series="Class 9 Social Studies",
        first=1, category="class_9_10", cls=9, subject="Social Studies", useful_for="Class 9",
        kind="foundation", subtitle="Std. IX · Module 1", description="Social studies for Class 9 school exams.",
    ))

    # Class 11 and 12 board set: one module per subject (earlier covers).
    for cls in (11, 12):
        for module, subject in enumerate(["Physics", "Chemistry", "Mathematics", "Biology"], 1):
            books.append(_book(
                slug=f"class-{cls}-{subject.lower()}-module-{module}",
                title=f"Class {cls} {subject}", series=f"Class {cls} IIT-JEE / NEET", first=module,
                category="class_11_12", cls=cls, subject=subject, useful_for=f"Class {cls} · IIT-JEE and NEET",
                kind="board", subtitle=f"Std. {ROMAN[cls]} · Module {module}", cover=cls == 11,
                description=f"Module {module} of the Class {cls} set: {subject.lower()} for boards, IIT-JEE and NEET.",
            ))

    # JEE and NEET: each subject is two books, Class 11 (first half of the modules) and Class 12.
    for exam, label, subjects, total in EXAMS:
        half = total // 2
        for subject in subjects:
            for cls, first, last in ((11, 1, half), (12, half + 1, total)):
                mods = module_label(first, last)
                books.append(_book(
                    slug=f"{exam}-{_slug(subject)}-class-{cls}-modules-{first}-{last}",
                    title=f"{exam.upper()} {subject} for Class {cls}", series=f"{exam.upper()} {subject}",
                    first=first, last=last, category=exam, cls=cls, subject=subject,
                    useful_for=f"Class {cls} · {label}", kind=exam, subtitle=f"Std. {ROMAN[cls]} · {mods} of {total}",
                    description=f"{mods} of the {total}-module {exam.upper()} {subject.lower()} course: everything for "
                                f"Class {cls}. Modules 1–{half} cover Class 11 and {half + 1}–{total} cover Class 12.",
                ))
    return books


def retired():
    """Slugs of books replaced by the sets above (one book per module). `load_books` hides them and
    takes them out of their series; they stay in the database so past orders still show them."""
    slugs = [f"class-{cls}-{_slug(s)}-module-{m}" for cls in (9, 10)
             for m, s in enumerate(["Physics", "Chemistry", "Mathematics", "Biology"], 1)]
    slugs += [f"class-{cls}-foundation-mathematics-modules-7-9" for cls in (9, 10)]  # now modules 7–8
    for exam, _, subjects, total in EXAMS:
        slugs += [f"{exam}-{_slug(s)}-module-{m}" for s in subjects for m in range(1, total + 1)]
    return slugs
