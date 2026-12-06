from django.db import models
from django.db.models import F, Q


class Book(models.Model):
    class Category(models.TextChoices):
        C9_10 = "class_9_10", "Class 9–10"
        C11_12 = "class_11_12", "Class 11–12"
        JEE = "jee", "JEE"
        NEET = "neet", "NEET"
        SOLVED = "solved_papers", "Solved papers"

    title = models.CharField(max_length=200)
    slug = models.SlugField(max_length=220, unique=True)
    subtitle = models.CharField(max_length=200, blank=True)
    category = models.CharField(max_length=20, choices=Category.choices, db_index=True)
    class_level = models.CharField(max_length=20, blank=True, help_text="e.g. Class 11, JEE Main + Advanced")
    subject = models.CharField(max_length=40, blank=True)
    useful_for = models.CharField(max_length=40, blank=True, help_text="e.g. JEE and NEET")
    author = models.CharField(max_length=120, blank=True)
    isbn = models.CharField(max_length=20, blank=True)
    edition = models.CharField(max_length=40, blank=True)
    pages = models.PositiveIntegerField(null=True, blank=True)
    description = models.TextField(blank=True)
    price = models.DecimalField(max_digits=8, decimal_places=2)
    mrp = models.DecimalField(max_digits=8, decimal_places=2)
    stock = models.PositiveIntegerField(default=0)
    weight_grams = models.PositiveIntegerField(null=True, blank=True)
    cover_public_id = models.CharField(max_length=200, blank=True)
    cover_url = models.URLField(max_length=500, blank=True)
    cover_color = models.CharField(max_length=7, default="#0F1B2D", help_text="Fallback cover colour")
    is_active = models.BooleanField(default=True)
    is_featured = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-is_featured", "title"]
        constraints = [
            models.CheckConstraint(condition=Q(price__gte=0), name="book_price_nonneg"),
            models.CheckConstraint(condition=Q(price__lte=F("mrp")), name="book_price_le_mrp"),
        ]

    def __str__(self):
        return self.title


class Chapter(models.Model):
    book = models.ForeignKey(Book, on_delete=models.CASCADE, related_name="chapters")
    number = models.PositiveSmallIntegerField()
    title = models.CharField(max_length=200)
    subject = models.CharField(max_length=40, blank=True)

    class Meta:
        ordering = ["book", "number"]
        constraints = [models.UniqueConstraint(fields=["book", "number"], name="chapter_unique_number")]

    def __str__(self):
        return f"{self.book.title} – ch. {self.number} {self.title}"
