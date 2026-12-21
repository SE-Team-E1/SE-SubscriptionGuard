from django.apps import AppConfig


class AbosConfig(AppConfig):
    name = 'abos'

    def ready(self):
        from . import signals  # noqa: F401
