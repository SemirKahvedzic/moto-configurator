"""End-to-end scenarios for the configurator (Playwright + pytest).

The Riverti vehicle is driven by a pre-rendered image set: every paint x
mirror-cap x rear-fascia combination exists for every exterior camera, so
thumbnails are always in the selected colour. A live 3D view uses the same
model. Prices are not published for this vehicle ("price on request").
"""

from __future__ import annotations

import re

import pytest
from playwright.sync_api import Page, expect

from conftest import VEHICLE_ID

DEFAULT_PAINT = "paint-brooklyn-grey"
EXTERIOR_CAMERAS = 6


def test_open_configurator_and_show_vehicle(configurator: Page) -> None:
    page = configurator
    expect(page).to_have_title("BMW M2 (G87) Configurator")
    expect(page.get_by_role("heading", level=1)).to_contain_text("BMW M2 (G87)")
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
    assert viewer.get_attribute("data-camera") == "front-three-quarter"

    page.get_by_test_id("camera-rear").click()
    expect(viewer).to_have_attribute("data-camera", "rear")
    page.wait_for_selector('[data-testid="vehicle-image"][data-loaded="true"]')
    expect(page.get_by_test_id("vehicle-image")).to_have_attribute("src", re.compile("rear"))

    # Keyboard navigation cycles cameras.
    page.get_by_role("region", name=re.compile("arrow keys")).focus()
    page.keyboard.press("ArrowRight")
    expect(viewer).to_have_attribute("data-camera", "front")
    page.keyboard.press("ArrowLeft")
    expect(viewer).to_have_attribute("data-camera", "rear")


def test_select_exterior_color_updates_image_and_every_thumbnail(configurator: Page) -> None:
    page = configurator
    page.get_by_test_id("option-paint-fire-red").click()
    expect(page.get_by_test_id("option-paint-fire-red")).to_have_attribute("aria-checked", "true")
    expect(page.get_by_test_id(f"option-{DEFAULT_PAINT}")).to_have_attribute("aria-checked", "false")
    page.wait_for_selector('[data-testid="vehicle-image"][data-loaded="true"]')
    expect(page.get_by_test_id("vehicle-image")).to_have_attribute("src", re.compile("paint-fire-red"))
    # Every exterior thumbnail is rendered in the chosen colour; none is "representative".
    thumbs = page.locator("[data-camera-id] img")
    assert thumbs.count() >= EXTERIOR_CAMERAS
    for i in range(thumbs.count()):
        src = thumbs.nth(i).get_attribute("src") or ""
        assert "paint-fire-red" in src or "interior" in src
    expect(page.get_by_test_id("representative-notice")).to_have_count(0)


def test_mirror_caps_and_rear_fascia_have_their_own_renders(configurator: Page) -> None:
    page = configurator
    page.get_by_test_id("option-mirror-body-colour").click()
    expect(page.get_by_test_id("option-mirror-body-colour")).to_have_attribute("aria-checked", "true")
    page.get_by_test_id("option-fascia-aluminium").click()
    page.wait_for_selector('[data-testid="vehicle-image"][data-loaded="true"]')
    expect(page.get_by_test_id("vehicle-image")).to_have_attribute(
        "src", re.compile(f"{DEFAULT_PAINT}(/|%2F)mirror-body-colour(/|%2F)fascia-aluminium")
    )
    expect(page.get_by_test_id("representative-notice")).to_have_count(0)


def test_upholstery_colours_follow_the_selected_article(configurator: Page) -> None:
    page = configurator
    page.get_by_test_id("category-trigger-interior").click()
    # Alcantara is the default: only its two approved codes are listed.
    expect(page.get_by_test_id("option-col-alcantara-9040")).to_be_visible()
    expect(page.get_by_test_id("option-col-alcantara-1398")).to_be_visible()
    expect(page.get_by_test_id("option-col-fard-2374")).to_have_count(0)
    # Switching the article swaps the colour list and picks a valid code automatically.
    page.get_by_test_id("option-uph-fard").click()
    expect(page.get_by_test_id("option-uph-fard")).to_have_attribute("aria-checked", "true")
    expect(page.get_by_test_id("option-col-fard-2374")).to_have_attribute("aria-checked", "true")
    expect(page.get_by_test_id("option-col-alcantara-9040")).to_have_count(0)
    page.get_by_test_id("option-col-fard-2356").click()
    expect(page.get_by_test_id("option-col-fard-2356")).to_have_attribute("aria-checked", "true")
    # Leathers are stitched in silver or black only.
    expect(page.get_by_test_id("option-stitch-tiffany")).to_have_count(0)
    page.get_by_test_id("option-stitch-black").click()
    expect(page.get_by_test_id("option-stitch-black")).to_have_attribute("aria-checked", "true")


def test_open_configuration_summary(configurator: Page) -> None:
    page = configurator
    page.get_by_test_id("option-paint-fire-red").click()
    page.get_by_test_id("open-summary").click()
    dialog = page.get_by_test_id("summary-dialog")
    expect(dialog).to_be_visible()
    expect(dialog).to_contain_text("Fire Red")
    expect(dialog).to_contain_text("requesting a quote")
    expect(dialog).not_to_contain_text("Base price")
    expect(page.get_by_test_id("summary-total")).to_have_count(0)
    page.get_by_test_id("summary-edit-interior").click()
    expect(dialog).to_be_hidden()
    expect(page.get_by_test_id("option-uph-alcantara")).to_be_visible()
    # "View 3D" shows the configured car in 3D inside the summary; "Back" returns to its images.
    page.get_by_test_id("open-summary").click()
    page.get_by_test_id("summary-view-3d").click()
    page.wait_for_selector('[data-testid="summary-3d"] canvas', timeout=90_000)
    expect(dialog).to_be_visible()
    page.get_by_test_id("summary-back").click()
    expect(page.get_by_test_id("summary-3d")).to_have_count(0)
    expect(page.get_by_test_id("summary-image-exterior")).to_be_visible()


def test_save_and_restore_configuration(configurator: Page) -> None:
    page = configurator
    page.get_by_test_id("option-paint-portimao-blue").click()
    page.get_by_test_id("option-mirror-gloss-black").click()

    page.get_by_test_id("open-save").click()
    page.get_by_test_id("save-name").fill("E2E blue black")
    page.get_by_test_id("save-submit").click()
    expect(page.get_by_test_id("save-dialog")).to_be_hidden()
    expect(page.get_by_text("Saved “E2E blue black”").first).to_be_visible()

    # A new visit starts from the defaults (unsaved changes are not kept); the saved configuration comes back via Load.
    page.reload(wait_until="networkidle")
    page.wait_for_selector('[data-testid="vehicle-image"][data-loaded="true"]')
    expect(page.get_by_test_id(f"option-{DEFAULT_PAINT}")).to_have_attribute("aria-checked", "true")
    page.get_by_test_id("open-load").click()
    load_dialog = page.get_by_test_id("load-dialog")
    expect(load_dialog).to_contain_text("E2E blue black")
    load_dialog.get_by_test_id("load-restore").first.click()
    expect(load_dialog).to_be_hidden()
    expect(page.get_by_test_id("option-mirror-gloss-black")).to_have_attribute("aria-checked", "true")
    expect(page.get_by_test_id("option-paint-portimao-blue")).to_have_attribute("aria-checked", "true")


def test_share_link_restores_configuration(configurator: Page) -> None:
    page = configurator
    page.get_by_test_id("option-paint-portimao-blue").click()
    page.context.grant_permissions(["clipboard-read", "clipboard-write"])
    page.get_by_test_id("share-button").click()
    share_url = page.evaluate("navigator.clipboard.readText()")
    assert "?c=" in share_url

    fresh = page.context.browser.new_context()
    try:
        other = fresh.new_page()
        other.goto(share_url, wait_until="networkidle")
        other.wait_for_selector('[data-testid="vehicle-image"][data-loaded="true"]')
        expect(other.get_by_test_id("option-paint-portimao-blue")).to_have_attribute("aria-checked", "true")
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


def test_3d_view_mode_renders_model_and_follows_thumbnails(configurator: Page) -> None:
    page = configurator
    viewer = page.get_by_test_id("vehicle-viewer")
    assert viewer.get_attribute("data-mode") == "photo"
    page.get_by_test_id("view-mode-3d").click()
    expect(viewer).to_have_attribute("data-mode", "3d")
    page.wait_for_selector('[data-testid="vehicle-model-viewer"] canvas', timeout=90_000)
    # Selections still work in 3D mode.
    page.get_by_test_id("option-paint-fire-red").click()
    expect(page.get_by_test_id("option-paint-fire-red")).to_have_attribute("aria-checked", "true")
    # The thumbnail strip is hidden in 3D: the camera is controlled by rotating the model.
    expect(page.locator("[data-camera-id]")).to_have_count(0)
    expect(page.get_by_test_id("center-camera")).to_have_count(0)
    # Zoom is clamped: scrolling far in/out keeps the car in view (canvas keeps rendering, no exception).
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
    expect(page.get_by_test_id("camera-front-three-quarter")).to_be_visible()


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

    expect(page.get_by_test_id("tab-exterior")).to_be_visible()
    page.get_by_test_id("option-paint-fire-red").click()
    expect(page.get_by_test_id("option-paint-fire-red")).to_have_attribute("aria-checked", "true")
    price_bar = page.get_by_test_id("price-bar")
    if viewport[0] < 640:
        # Phones: the Summary / Request bar sits at the end of the page, not pinned to the bottom.
        expect(price_bar).not_to_be_in_viewport()
        price_bar.scroll_into_view_if_needed()
        expect(price_bar).to_be_in_viewport()
        page.evaluate("window.scrollTo(0, 0)")
    else:
        # Tablets (and desktop): pinned to the bottom of the screen.
        expect(price_bar).to_be_in_viewport()
    page.get_by_test_id("tab-interior").click()
    expect(page.get_by_test_id("option-uph-alcantara")).to_be_visible()
    page.get_by_test_id("camera-rear").click()
    expect(page.get_by_test_id("vehicle-viewer")).to_have_attribute("data-camera", "rear")


def test_showroom_backdrop_shows_the_car_layer_on_the_showroom_photo(page: Page, base_url: str) -> None:
    page.goto(f"{base_url}/configurator/{VEHICLE_ID}", wait_until="networkidle")
    page.wait_for_selector('[data-testid="vehicle-image"][data-loaded="true"]')
    expect(page.get_by_test_id("camera-top")).to_have_count(1)

    page.get_by_test_id("backdrop-noir").click()
    expect(page.get_by_test_id("backdrop-noir")).to_have_attribute("aria-pressed", "true")
    expect(page.get_by_test_id("backdrop-plate")).to_have_attribute("src", re.compile(r"/scenes/noir\.webp"))
    expect(page.get_by_test_id("vehicle-image")).to_have_attribute("src", re.compile(r"/front-three-quarter\.noir\.webp"))
    expect(page.get_by_test_id("vehicle-image")).to_have_attribute("data-loaded", "true")
    # A level showroom camera has no top view.
    expect(page.get_by_test_id("camera-top")).to_have_count(0)

    # The summary shows the car in the same showroom: the car layer on the showroom photograph.
    page.get_by_test_id("open-summary").click()
    expect(page.get_by_test_id("summary-backdrop-plate")).to_have_attribute("src", re.compile(r"/scenes/noir\.webp"))
    expect(page.get_by_test_id("summary-image-exterior")).to_have_attribute("src", re.compile(r"\.noir\.webp"))
    page.get_by_test_id("summary-continue").click()

    page.get_by_test_id("backdrop-studio").click()
    expect(page.get_by_test_id("backdrop-plate")).to_have_count(0)
    expect(page.get_by_test_id("camera-top")).to_have_count(1)
    page.get_by_test_id("open-summary").click()
    expect(page.get_by_test_id("summary-backdrop-plate")).to_have_count(0)
