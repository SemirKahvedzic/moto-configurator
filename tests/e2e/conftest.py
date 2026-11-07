"""Shared fixtures for the Car Configurator end-to-end tests.

Run against a server you started yourself (``npm run dev`` or ``npm run build &&
npm run start``)::

    E2E_BASE_URL=http://localhost:3000 py -m pytest tests/e2e

``E2E_BASE_URL`` defaults to http://localhost:3000.

If the target is password-protected (``SITE_PASSWORD`` set on the server), pass
the same credentials as ``E2E_BASIC_AUTH=username:password`` so Playwright
answers the HTTP Basic Auth challenge.
"""

from __future__ import annotations

import os
import re

import pytest
from playwright.sync_api import Page, expect

VEHICLE_ID = "riverti-retromod"


@pytest.fixture(scope="session")
def base_url() -> str:
    return os.environ.get("E2E_BASE_URL", "http://localhost:3000").rstrip("/")


@pytest.fixture(scope="session")
def browser_context_args(browser_context_args: dict) -> dict:
    """Forwards ``E2E_BASIC_AUTH`` (``user:pass``) as HTTP credentials."""
    raw = os.environ.get("E2E_BASIC_AUTH", "")
    if ":" in raw:
        username, password = raw.split(":", 1)
        return {**browser_context_args, "http_credentials": {"username": username, "password": password}}
    return browser_context_args


@pytest.fixture
def configurator(page: Page, base_url: str) -> Page:
    """Opens the demo vehicle and waits for the first photo to render."""
    page.goto(f"{base_url}/configurator/{VEHICLE_ID}", wait_until="networkidle")
    expect(page.get_by_test_id("car-configurator")).to_be_visible()
    page.wait_for_selector('[data-testid="vehicle-image"][data-loaded="true"]')
    return page


def parse_price(text: str) -> int:
    """'131.400 €' -> 131400 (locale-agnostic: keeps digits only)."""
    digits = re.sub(r"[^\d]", "", text)
    assert digits, f"no digits in price text {text!r}"
    return int(digits)


def total_price(page: Page) -> int:
    return parse_price(page.get_by_test_id("total-price").inner_text())
