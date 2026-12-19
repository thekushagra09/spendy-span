"""Hosted WSGI entry point. Supply database settings through environment variables."""
from app import make_app
from db import settings

application = make_app(settings(), secure=True)
