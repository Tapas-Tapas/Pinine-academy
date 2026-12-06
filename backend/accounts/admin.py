from django.contrib import admin

from .models import User


@admin.register(User)
class UserAdmin(admin.ModelAdmin):
    list_display = ["email", "full_name", "role", "student_class", "email_verified", "is_active", "date_joined"]
    list_filter = ["role", "student_class", "email_verified", "is_active"]
    search_fields = ["email", "full_name", "whatsapp"]
    exclude = ["password"]
