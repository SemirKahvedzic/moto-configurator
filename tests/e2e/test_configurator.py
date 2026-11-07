"""End-to-end scenarios for the configurator (Playwright + pytest).

The sports bike is driven by a pre-rendered image set: every paint x exhaust x
seat combination exists for every camera (left, front, right, rear), so
thumbnails are always in the selected colour. A live 3D view uses the same
model. Prices are not published for this vehicle ("price on request").
"""

from __future__ import annotations

import re

import pytest
from playwright.sync_api import Page, expect

from conftest import VEHICLE_ID

DEFAULT_PAINT = "paint-racing-red"
CAMERAS = 4


def test_open_configurator_and_show_vehicle(configurator: Page) -> None:
    page = configurator
    expect(page).to_have_title("Sports Bike Configurator")
    expect(page.get_by_role("heading", level=1)).to_contain_text("Sports Bike")
    image = page.get_by_test_id("vehicle-image")
    expect(image).to_be_visible()
    assert image.get_attribute("data-loaded") == "true"
    assert image.evaluate("img => img.naturalWidth") > 0
    # No published prices: the bar says so and shows no total.
    expect(page.get_by_test_id("price-bar")).to_contain_text(re.compile("price on request", re.I))
    expect(page.get_by_test_id("total-price")).to_have_count(0)


def test_change_camera_angle(configurator: Page) -> None:
    page = configurator
    viewer = page.get_by_test_id("vehicle-viewer")
    assert viewer.get_attribute("data-camera") == "left"

    page.get_by_test_id("camera-front").click()
    expect(viewer).to_have_attribute("data-camera", "front")
    page.wait_for_selector('[data-testid="vehicle-image"][data-loaded="true"]')
    expect(page.get_by_test_id("vehicle-image")).to_have_attribute("src", re.compile("front"))

    # Keyboard navigation cycles cameras.
    page.get_by_role("region", name=re.compile("arrow keys")).focus()
    page.keyboard.press("ArrowRight")
    expect(viewer).to_have_attribute("data-camera", "right")
    page.keyboard.press("ArrowLeft")
    expect(viewer).to_have_attribute("data-camera", "front")


def test_select_paint_updates_image_and_every_thumbnail(configurator: Page) -> None:
    page = configurator
    page.get_by_test_id("option-paint-ocean-blue").click()
    expect(page.get_by_test_id("option-paint-ocean-blue")).to_have_attribute("aria-checked", "true")
    expect(page.get_by_test_id(f"option-{DEFAULT_PAINT}")).to_have_attribute("aria-checked", "false")
    page.wait_for_selector('[data-testid="vehicle-image"][data-loaded="true"]')
    expect(page.get_by_test_id("vehicle-image")).to_have_attribute("src", re.compile("paint-ocean-blue"))
    # The rotation slider offers every view; "Your build" names the paint; nothing is "representative".
    expect(page.locator("[data-camera-id]")).to_have_count(CAMERAS)
    expect(page.get_by_test_id("build-card")).to_contain_text("Ocean Blue")
    expect(page.get_by_test_id("representative-notice")).to_have_count(0)


def test_exhaust_and_seat_have_their_own_renders_and_turn_the_view(configurator: Page) -> None:
    page = configurator
    viewer = page.get_by_test_id("vehicle-viewer")
    page.get_by_test_id("tab-exhaust").click()
    page.get_by_test_id("option-exhaust-black").click()
    expect(page.get_by_test_id("option-exhaust-black")).to_have_attribute("aria-checked", "true")
    # The exhaust is on the right of the bike: the stage turns there.
    expect(viewer).to_have_attribute("data-camera", "right")
    page.get_by_test_id("tab-seat").click()
    page.get_by_test_id("option-seat-tan").click()
    expect(viewer).to_have_attribute("data-camera", "left")
    page.wait_for_selector('[data-testid="vehicle-image"][data-loaded="true"]')
    expect(page.get_by_test_id("vehicle-image")).to_have_attribute(
        "src", re.compile(f"{DEFAULT_PAINT}(/|%2F)exhaust-black(/|%2F)exhaust-titanium(/|%2F)seat-leather(/|%2F)seat-tan")
    )
    expect(page.get_by_test_id("representative-notice")).to_have_count(0)


def test_open_configuration_summary(configurator: Page) -> None:
    page = configurator
    page.get_by_test_id("option-paint-ocean-blue").click()
    page.get_by_test_id("open-summary").click()
    dialog = page.get_by_test_id("summary-dialog")
    expect(dialog).to_be_visible()
    expect(dialog).to_contain_text("Ocean Blue")
    expect(dialog).to_contain_text("requesting a quote")
    expect(dialog).not_to_contain_text("Base price")
    expect(page.get_by_test_id("summary-total")).to_have_count(0)
    page.get_by_test_id("summary-edit-paint").click()
    expect(dialog).to_be_hidden()
    expect(page.get_by_test_id("option-paint-ocean-blue")).to_be_visible()
    # "View 3D" shows the configured bike in 3D inside the summary; "Back" returns to its image.
    page.get_by_test_id("open-summary").click()
    page.get_by_test_id("summary-view-3d").click()
    page.wait_for_selector('[data-testid="summary-3d"] canvas', timeout=90_000)
    expect(dialog).to_be_visible()
    page.get_by_test_id("summary-back").click()
    expect(page.get_by_test_id("summary-3d")).to_have_count(0)
    expect(page.get_by_test_id("summary-image-exterior")).to_be_visible()


def test_save_and_restore_configuration(configurator: Page) -> None:
    page = configurator
    page.get_by_test_id("option-paint-ocean-blue").click()
    page.get_by_test_id("tab-seat").click()
    page.get_by_test_id("option-seat-tan").click()

    page.get_by_test_id("open-save").click()
    page.get_by_test_id("save-name").fill("E2E blue tan")
    page.get_by_test_id("save-submit").click()
    expect(page.get_by_test_id("save-dialog")).to_be_hidden()
    expect(page.get_by_text("Saved “E2E blue tan”").first).to_be_visible()

    # A new visit starts from the defaults (unsaved changes are not kept); the saved configuration comes back via Load.
    page.reload(wait_until="networkidle")
    page.wait_for_selector('[data-testid="vehicle-image"][data-loaded="true"]')
    expect(page.get_by_test_id(f"option-{DEFAULT_PAINT}")).to_have_attribute("aria-checked", "true")
    page.get_by_test_id("open-load").click()
    load_dialog = page.get_by_test_id("load-dialog")
    expect(load_dialog).to_contain_text("E2E blue tan")
    load_dialog.get_by_test_id("load-restore").first.click()
    expect(load_dialog).to_be_hidden()
    expect(page.get_by_test_id("option-paint-ocean-blue")).to_have_attribute("aria-checked", "true")
    page.get_by_test_id("tab-seat").click()
    expect(page.get_by_test_id("option-seat-tan")).to_have_attribute("aria-checked", "true")


def test_share_link_restores_configuration(configurator: Page) -> None:
    page = configurator
    page.get_by_test_id("option-paint-ocean-blue").click()
    page.context.grant_permissions(["clipboard-read", "clipboard-write"])
    page.get_by_test_id("share-button").click()
    share_url = page.evaluate("navigator.clipboard.readText()")
    assert "?c=" in share_url

    fresh = page.context.browser.new_context()
    try:
        other = fresh.new_page()
        other.goto(share_url, wait_until="networkidle")
        other.wait_for_selector('[data-testid="vehicle-image"][data-loaded="true"]')
        expect(other.get_by_test_id("option-paint-ocean-blue")).to_have_attribute("aria-checked", "true")
    finally:
        fresh.close()


def test_inquiry_form_validation_and_demo_submission(configurator: Page) -> None:
    page = configurator
    page.get_by_test_id("open-request").click()
    expect(page.get_by_test_id("request-form")).to_be_visible()

    page.get_by_test_id("request-submit").click()
    expect(page.get_by_test_id("error-fullName")).to_be_visible()
    expect(page.get_by_test_id("error-email")).to_be_visible()
    expect(page.get_by_test_id("error-phone")).to_be_visible()
    expect(page.get_by_test_id("error-country")).to_be_visible()

    page.fill("#fullName", "Ada Lovelace")
    page.fill("#email", "not-an-email")
    page.fill("#phone", "+387 61 123 456")
    page.select_option("#country", "BA")
    page.get_by_test_id("request-submit").click()
    expect(page.get_by_test_id("error-email")).to_be_visible()
    expect(page.get_by_test_id("error-fullName")).to_have_count(0)

    page.fill("#email", "ada@example.com")
    page.get_by_test_id("request-submit").click()
    expect(page.get_by_test_id("request-demo-result")).to_be_visible()
    expect(page.get_by_test_id("request-demo-result")).to_contain_text("not sent")
    expect(page.get_by_test_id("request-sent")).to_have_count(0)


def test_3d_view_mode_renders_model(configurator: Page) -> None:
    page = configurator
    viewer = page.get_by_test_id("vehicle-viewer")
    assert viewer.get_attribute("data-mode") == "photo"
    page.get_by_test_id("view-mode-3d").click()
    expect(viewer).to_have_attribute("data-mode", "3d")
    page.wait_for_selector('[data-testid="vehicle-model-viewer"] canvas', timeout=90_000)
    # Selections still work in 3D mode.
    page.get_by_test_id("option-paint-ocean-blue").click()
    expect(page.get_by_test_id("option-paint-ocean-blue")).to_have_attribute("aria-checked", "true")
    # The thumbnail strip is hidden in 3D: the camera is controlled by rotating the model.
    expect(page.locator("[data-camera-id]")).to_have_count(0)
    expect(page.get_by_test_id("center-camera")).to_have_count(0)
    # Zoom is clamped: scrolling far in/out keeps the bike in view (canvas keeps rendering, no exception).
    canvas = page.locator('[data-testid="vehicle-model-viewer"] canvas')
    box = canvas.bounding_box()
    assert box is not None
    page.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
    for _ in range(25):
        page.mouse.wheel(0, 800)
    for _ in range(50):
        page.mouse.wheel(0, -800)
    expect(canvas).to_be_visible()
    page.get_by_test_id("view-mode-photo").click()
    expect(viewer).to_have_attribute("data-mode", "photo")
    expect(page.get_by_test_id("camera-left")).to_be_visible()


def test_invalid_share_link_is_ignored(page: Page, base_url: str) -> None:
    page.goto(f"{base_url}/configurator/{VEHICLE_ID}?c=not-a-valid-share-param", wait_until="networkidle")
    page.wait_for_selector('[data-testid="vehicle-image"][data-loaded="true"]')
    expect(page.get_by_text("share link is invalid").first).to_be_visible()
    expect(page.get_by_test_id(f"option-{DEFAULT_PAINT}")).to_have_attribute("aria-checked", "true")


def test_unknown_vehicle_shows_not_found(page: Page, base_url: str) -> None:
    response = page.goto(f"{base_url}/configurator/does-not-exist")
    assert response is not None
    expect(page.get_by_role("heading", name="Page not found")).to_be_visible()
    expect(page.get_by_test_id("car-configurator")).to_have_count(0)


@pytest.mark.parametrize("viewport", [(390, 844), (768, 1024)], ids=["phone", "tablet"])
def test_responsive_layout_has_no_horizontal_overflow(page: Page, base_url: str, viewport: tuple[int, int]) -> None:
    page.set_viewport_size({"width": viewport[0], "height": viewport[1]})
    page.goto(f"{base_url}/configurator/{VEHICLE_ID}", wait_until="networkidle")
    page.wait_for_selector('[data-testid="vehicle-image"][data-loaded="true"]')

    scroll_width = page.evaluate("document.documentElement.scrollWidth")
    inner_width = page.evaluate("window.innerWidth")
    assert scroll_width <= inner_width, f"horizontal overflow: {scroll_width} > {inner_width}"

    page.get_by_test_id("option-paint-ocean-blue").click()
    expect(page.get_by_test_id("option-paint-ocean-blue")).to_have_attribute("aria-checked", "true")
    # Phones / tablets: the options panel (tabs, choices, Summary / Request) follows the motorcycle.
    page.get_by_test_id("tab-exhaust").click()
    expect(page.get_by_test_id("option-exhaust-steel")).to_be_visible()
    price_bar = page.get_by_test_id("price-bar")
    price_bar.scroll_into_view_if_needed()
    expect(price_bar).to_be_in_viewport()
    expect(page.get_by_test_id("open-request")).to_be_visible()
    page.evaluate("window.scrollTo(0, 0)")
    page.get_by_test_id("camera-rear").click()
    expect(page.get_by_test_id("vehicle-viewer")).to_have_attribute("data-camera", "rear")
