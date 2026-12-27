from flask import Flask, request, jsonify, send_file, send_from_directory, url_for, Response
from flask_cors import CORS
from PIL import Image
from html import escape
import hashlib
import json
import os
import threading
import time
import urllib.parse
import urllib.request
from io import BytesIO

SITE_URL = os.environ.get('SITE_URL', 'https://afa-editor.app')
API_URL = os.environ.get('API_URL', 'https://afa-editor.ew.r.appspot.com')
DEFAULT_OG_IMAGE = f'{SITE_URL}/og-image.png'
DEFAULT_OG_IMAGE_WIDTH = '1200'
DEFAULT_OG_IMAGE_HEIGHT = '630'

app = Flask(__name__, static_folder='public', static_url_path='/')

allowed_origins = [
    "https://afa-editor.vercel.app",
    "https://www.afa-editor.app",
    "https://afa-editor.app",
]
if os.environ.get('AFA_DEV') == '1' or os.environ.get('FLASK_ENV') == 'development':
    allowed_origins.extend(["http://localhost:3000", "http://127.0.0.1:3000"])

CORS(app, resources={r"/api/*": {"origins": allowed_origins}}, supports_credentials=True)


@app.before_request
def handle_preflight():
    if request.method == 'OPTIONS':
        response = app.make_default_options_response()
        return apply_local_dev_cors(response)


@app.after_request
def apply_local_dev_cors(response):
    origin = request.headers.get('Origin')
    if origin and origin.startswith(('http://localhost', 'http://127.0.0.1')):
        response.headers['Access-Control-Allow-Origin'] = origin
        response.headers['Access-Control-Allow-Credentials'] = 'true'
        response.headers['Access-Control-Allow-Headers'] = 'Content-Type, Authorization'
        response.headers['Access-Control-Allow-Methods'] = 'GET, POST, OPTIONS'
        response.headers['Vary'] = response.headers.get('Vary', 'Origin')
    return response

# Use absolute paths for file access
base_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), 'traits'))

special_assets = {
    'german_ape_club_clothes': os.path.join(base_dir, 'memes', 'german_ape_club_clothes.png'),
    'apefest_merch': os.path.join(base_dir, 'memes', 'apefest_merch.png'),
    'apefest_merch_2025': os.path.join(base_dir, 'memes', 'apefest_merch_2025.png'),
    'tt_hoodie': os.path.join(base_dir, 'memes', 'tt_hoodie.png'),
    'bimmer_jacket': os.path.join(base_dir, 'memes', 'bimmer_jacket.png'),
    'bape_blue_shirt': os.path.join(base_dir, 'memes', 'bape_blue_shirt.png'),
    'apechain_hoodie_black': os.path.join(base_dir, 'memes', 'apechain_hoodie_black.png'),
    'apechain_hoodie_orange': os.path.join(base_dir, 'memes', 'apechain_hoodie_orange.png'),
    'apechain_hoodie_blue': os.path.join(base_dir, 'memes', 'apechain_hoodie_blue.png'),
    'cheetah_hoodie': os.path.join(base_dir, 'memes', 'cheetah_hoodie.png'),
    'apefest_jacket': os.path.join(base_dir, 'memes', 'apefest-jacket.png'),
    'magic_eden': os.path.join(base_dir, 'memes', 'magic_eden_clothes.png'),
    'french_stripes': os.path.join(base_dir, 'memes', 'french_stripes.png'),
    'cats_shirt': os.path.join(base_dir, 'memes', 'cats_shirt.png'),
    '49ers': os.path.join(base_dir, 'memes', '49ers.png'),
    'chiefs': os.path.join(base_dir, 'memes', 'chiefs.png'),
    'applied_primate_coat': os.path.join(base_dir, 'memes', 'applied_primate_coat.png'),
    'btc_hoodie': os.path.join(base_dir, 'memes', 'btc_hoodie.png'),
    'bape_coach': os.path.join(base_dir, 'memes', 'bape_coach.png'),
    'bape_shirt': os.path.join(base_dir, 'memes', 'bape_shirt.png'),
    'jacket': os.path.join(base_dir, 'memes', 'jacket.png'),
    'bape_hoodie_red': os.path.join(base_dir, 'memes', 'bape_hoodie_red.png'),
    'bape_hoodie_green': os.path.join(base_dir, 'memes', 'bape_hoodie_green.png'),
    'adidas_hoodie': os.path.join(base_dir, 'memes', 'adidas_hoodie.png'),
    'adidas_yellow': os.path.join(base_dir, 'memes', 'adidas_yellow.png'),
    'sweater': os.path.join(base_dir, 'memes', 'sweater.png'),
    'blazer': os.path.join(base_dir, 'memes', 'blazer.png'),
    'naked': os.path.join(base_dir, '_blank.png'),
    'singe_hoodie': os.path.join(base_dir, 'memes', 'singe_hoodie.png'),
    'singe_hoodie_glow': os.path.join(base_dir, 'memes', 'singe_hoodie_glow.png'),
    'singe_hoodie_robot': os.path.join(base_dir, 'memes', 'singe_hoodie_robot.png'),
    'singe_hoodie_glow_robot': os.path.join(base_dir, 'memes', 'singe_hoodie_glow_robot.png'),

    'mindfully_bored_hoodie': os.path.join(base_dir, 'memes', 'mindfully bored hoodie.png'),
    'ape_solar_hoodie_black': os.path.join(base_dir, 'memes', 'ape solar hoodie black.png'),
    'ape_solar_hoodie_blue': os.path.join(base_dir, 'memes', 'ape solar hoodie blue.png'),
    'vegas': os.path.join(base_dir, 'memes', 'vegas_shirt.png'),
}

main_assets = {
    'dr_bombay_strawberry_cream': os.path.join(base_dir, 'memes', 'dr_bombay_strawberry_cream.png'),
    'dr_bombay_baked_blueberry_muffin': os.path.join(base_dir, 'memes', 'dr_bombay_baked_blueberry_muffin.png'),
    'dr_bombay_iced_out_orange': os.path.join(base_dir, 'memes', 'dr_bombay_iced_out_orange.png'),
    'dr_bombay_peanut_butter': os.path.join(base_dir, 'memes', 'dr_bombay_peanut_butter.png'),
    'vegas': os.path.join(base_dir, 'memes', 'vegas_hand.png'),
    'blever_pass': os.path.join(base_dir, 'memes', 'blever_pass.png'),
    'gordon': os.path.join(base_dir, 'memes', 'gordon.png'),
    'dookie_dash': os.path.join(base_dir, 'memes', 'dookie_dash.png'),
    'smartphone_gm': os.path.join(base_dir, 'memes', 'smartphone_gm.png'),
    'sardines': os.path.join(base_dir, 'memes', 'sardines.png'),
    'pipe': os.path.join(base_dir, 'memes', 'pipe.png'),
    'basketball': os.path.join(base_dir, 'memes', 'basketball.png'),
    'pray': os.path.join(base_dir, 'memes', 'pray.png'),
    'shiny-gm': os.path.join(base_dir, 'memes', 'shiny-gm.png'),
    'thumbsup': os.path.join(base_dir, 'memes', 'thumbsup.png'),
    'ramen': os.path.join(base_dir, 'memes', 'ramen.png'),
    'magic_eden': os.path.join(base_dir, 'memes', 'magic_eden_hand.png'),
    'gm_espresso': os.path.join(base_dir, 'memes', 'gm_espresso.png'),
    'banana': os.path.join(base_dir, 'memes', 'banana_hand.png'),
    'otherside': os.path.join(base_dir, 'memes', 'otherside.png'),
    'cheers': os.path.join(base_dir, 'memes', 'cheers.png'),
    'candle': os.path.join(base_dir, 'memes', 'candle.png'),
    'apecoin_hands1': os.path.join(base_dir, 'memes', 'apecoin_hands1.png'),
    'apecoin_hands2': os.path.join(base_dir, 'memes', 'apecoin_hands2.png'),
    'shoe': os.path.join(base_dir, 'memes', 'bape_shoe.png'),
    'peace': os.path.join(base_dir, 'memes', 'peace.png'),
    'baguette': os.path.join(base_dir, 'memes', 'baguette.png'),
    'balloon_moon': os.path.join(base_dir, 'memes', 'balloon_moon.png'),
    'clubhouse': os.path.join(base_dir, 'memes', 'clubhouse.png'),
    'moon_coffee': os.path.join(base_dir, 'memes', 'moon_coffee.png'),
    'fireworks': os.path.join(base_dir, 'memes', 'fireworks.png'),
    'balloon_fireworks': os.path.join(base_dir, 'memes', 'balloon_fireworks.png'),
    'matchstick': os.path.join(base_dir, 'memes', 'matchstick.png'),
    'ape_solar_sun_hand': os.path.join(base_dir, 'memes', 'ape solar sun hand.png'),
}

mouth_assets = {
    'lollipop': os.path.join(base_dir, 'memes', 'lollipop.png'),
    'banana_punch_gm': os.path.join(base_dir, 'memes', 'banana_punch_gm.png'),
    'banana_smile': os.path.join(base_dir, 'memes', 'banana_smile.png'),
    'big_smile': os.path.join(base_dir, 'memes', 'smile', 'big_smile.png'),
    'multicolor_smile': os.path.join(base_dir, 'memes', 'smile', 'multicolor.png'),
    'diamond_smile': os.path.join(base_dir, 'memes', 'smile', 'diamond.png'),
    'gold_smile': os.path.join(base_dir, 'memes', 'smile', 'gold.png'),
    'unshaven_smile': os.path.join(base_dir, 'memes', 'smile', 'unshaven.png'),
    'doodles_rainbow': os.path.join(base_dir, 'memes', 'doodles_rainbow.png'),
    'tree': os.path.join(base_dir, 'memes', 'tree.png'),
    'tree_unshaven': os.path.join(base_dir, 'memes', 'tree_unshaven.png'),
    'apechain_grin': os.path.join(base_dir, 'memes', 'smile', 'apechain_grin.png'),
    'apechain_grin_unshaven': os.path.join(base_dir, 'memes', 'smile', 'apechain_grin_unshaven.png')
    # Add more asset types here as needed
}

hat_assets = {
    'german_ape_club_hat': os.path.join(base_dir, 'memes', 'german_ape_club_hat.png'),
    'mindfully_bored_cap': os.path.join(base_dir, 'memes', 'mindfully bored cap.png'),
    'designer_toshiro_hat': os.path.join(base_dir, 'memes', 'designer_toshiro_hat.png'),
    'apechain_cap': os.path.join(base_dir, 'memes', 'apechain_cap_black.png'),
    'apechain_hat_blue': os.path.join(base_dir, 'memes', 'apechain_hat_blue.png'),
    'apechain_hat_orange': os.path.join(base_dir, 'memes', 'apechain_hat_orange.png'),
    'cats_hat': os.path.join(base_dir, 'memes', 'cats_hat.png'),
    'beret': os.path.join(base_dir, 'memes', 'beret.png'),
    'pudgy_hat': os.path.join(base_dir, 'memes', 'pudgy_hat.png'),
    'pudgy_hat2': os.path.join(base_dir, 'memes', 'pudgy_hat2.png'),
    'glitter_cowboy_hat': os.path.join(base_dir, 'memes', 'glitter_cowboy_hat.png'),
    'plunger': os.path.join(base_dir, 'memes', 'plunger.png'),
    'vegas': os.path.join(base_dir, 'memes', 'vegas_hat.png'),
}

eyes_assets = {
    'apecoin_glasses': os.path.join(base_dir, 'memes', 'apecoin_glasses.png'),
    'apechain_glasses': os.path.join(base_dir, 'memes', 'apechain_glasses.png'),
    'btc_eyes': os.path.join(base_dir, 'memes', 'btc_eyes.png'),
    'dookey_eyes': os.path.join(base_dir, 'memes', 'dookey_eyes.png'),
    'star_glasses': os.path.join(base_dir, 'memes', 'star_glasses.png'),
    'vision_pro': os.path.join(base_dir, 'memes', 'vision_pro.png'),
    'vegas': os.path.join(base_dir, 'memes', 'vegas_eyes.png'),
}

club_assets = {
    'dubai': os.path.join(base_dir, 'memes', 'dubai.png'),
    'elite': os.path.join(base_dir, 'memes', 'elite.png')
}

additional_assets = {
    'tt_background': os.path.join(base_dir, 'memes', 'tt_logo_blue.png'),
    'tt_background_red': os.path.join(base_dir, 'memes', 'tt_logo_red.png'),
    'top_trader': os.path.join(base_dir, 'memes', 'tt_frame_blue.png'),
    'top_trader_red': os.path.join(base_dir, 'memes', 'tt_frame_red.png'),
    'unclogged': os.path.join(base_dir, 'memes', 'unclogged.png'),
    'magic_eden_front': os.path.join(base_dir, 'memes', 'magic_eden_front.png'),
    'magic_eden_bg': os.path.join(base_dir, 'memes', 'magic_eden_bg.png'),
    'hex_dark': os.path.join(base_dir, 'memes', 'hex_dark.png'),
    'hex_light': os.path.join(base_dir, 'memes', 'hex_light.png'),
    'small_ape': 'resize_to_small', 
    'snow': os.path.join(base_dir, 'memes', 'snow.png'),
    'confetti': os.path.join(base_dir, 'memes', 'confetti.png'),
    'verified': os.path.join(base_dir, 'memes', 'mask2.png'),
    'transparent': os.path.join(base_dir, '_blank.png'),
    'selfie': os.path.join(base_dir, '_blank.png'),
    'head_black': os.path.join(base_dir, 'Heads', 'head_black.png'),
    'head_blue': os.path.join(base_dir, 'Heads', 'head_blue.png'),
    'head_brown': os.path.join(base_dir, 'Heads', 'head_brown.png'),
    'head_cheetah': os.path.join(base_dir, 'Heads', 'head_cheetah.png'),
    'head_cream': os.path.join(base_dir, 'Heads', 'head_cream.png'),
    'head_dark_brown': os.path.join(base_dir, 'Heads', 'head_dark_brown.png'),
    'head_death_bot': os.path.join(base_dir, 'Heads', 'head_death_bot.png'),
    'head_dmt': os.path.join(base_dir, 'Heads', 'head_dmt.png'),
    'head_golden_brown': os.path.join(base_dir, 'Heads', 'head_golden_brown.png'),
    'head_gray': os.path.join(base_dir, 'Heads', 'head_gray.png'),
    'head_noise': os.path.join(base_dir, 'Heads', 'head_noise.png'),
    'head_pink': os.path.join(base_dir, 'Heads', 'head_pink.png'),
    'head_red': os.path.join(base_dir, 'Heads', 'head_red.png'),
    'head_robot': os.path.join(base_dir, 'Heads', 'head_robot.png'),
    'head_solid_gold': os.path.join(base_dir, 'Heads', 'head_solid_gold.png'),
    'head_tan': os.path.join(base_dir, 'Heads', 'head_tan.png'),
    'head_trippy': os.path.join(base_dir, 'Heads', 'head_trippy.png'),
    'head_white': os.path.join(base_dir, 'Heads', 'head_white.png'),
    'head_zombie': os.path.join(base_dir, 'Heads', 'head_zombie.png'),
    'hoodie_black': os.path.join(base_dir, 'Hoodie_Fur', 'Black.png'),
    'hoodie_blue': os.path.join(base_dir, 'Hoodie_Fur', 'Blue.png'),
    'hoodie_brown': os.path.join(base_dir, 'Hoodie_Fur', 'Brown.png'),
    'hoodie_cheetah': os.path.join(base_dir, 'Hoodie_Fur', 'Cheetah.png'),
    'hoodie_cream': os.path.join(base_dir, 'Hoodie_Fur', 'Cream.png'),
    'hoodie_dark_brown': os.path.join(base_dir, 'Hoodie_Fur', 'Dark Brown.png'),
    'hoodie_dmt': os.path.join(base_dir, 'Hoodie_Fur', 'Dmt.png'),
    'hoodie_golden_brown': os.path.join(base_dir, 'Hoodie_Fur', 'Golden Brown.png'),
    'hoodie_gray': os.path.join(base_dir, 'Hoodie_Fur', 'Gray.png'),
    'hoodie_noise': os.path.join(base_dir, 'Hoodie_Fur', 'Noise.png'),
    'hoodie_pink': os.path.join(base_dir, 'Hoodie_Fur', 'Pink.png'),
    'hoodie_red': os.path.join(base_dir, 'Hoodie_Fur', 'Red.png'),
    'hoodie_solid_gold': os.path.join(base_dir, 'Hoodie_Fur', 'Solid Gold.png'),
    'hoodie_tan': os.path.join(base_dir, 'Hoodie_Fur', 'Tan.png'),
    'hoodie_trippy': os.path.join(base_dir, 'Hoodie_Fur', 'Trippy.png'),
    'hoodie_white': os.path.join(base_dir, 'Hoodie_Fur', 'White.png'),
    'hoodie_zombie': os.path.join(base_dir, 'Hoodie_Fur', 'Zombie.png'),
    'hoodie_robot': os.path.join(base_dir, 'Hoodie_Fur', 'Robot.png'),
    'hoodie_death_bot': os.path.join(base_dir, 'Hoodie_Fur', 'Death Bot.png'),
    'background_glow': os.path.join(base_dir, 'memes', 'background_glow.png'),
    'vintage_frame': os.path.join(base_dir, 'memes', 'vintage_frame.png')
    # Add more assets as needed
}

# RGB values for each color name
color_map = {
    "Aquamarine": (86, 183, 150, 0.4),
    "Army Green": (90, 90, 48, 0.4),
    "Blue": (142, 183, 195, 0.4),
    "Gray": (164, 165, 166, 0.4),
    "New Punk Blue": (55, 81, 98, 0.4),
    "Orange": (182, 123, 56, 0.4),
    "Purple": (87, 75, 89, 0.4),
    "Yellow": (180, 180, 137, 0.4)
}

def _filename_variants(filename):
    """Space/underscore variants (e.g. Death Bot.png vs Death_Bot.png)."""
    seen = {filename}
    variants = [filename]
    if ' ' in filename:
        spaced = filename.replace(' ', '_')
        if spaced not in seen:
            seen.add(spaced)
            variants.append(spaced)
    if '_' in filename:
        underscored = filename.replace('_', ' ')
        if underscored not in seen:
            seen.add(underscored)
            variants.append(underscored)
    return variants


def resolve_asset_path(path):
    """Resolve asset paths on case-sensitive filesystems (e.g. head_zombie.PNG vs .png)."""
    if os.path.isfile(path):
        return path
    directory, filename = os.path.split(path)
    if not directory or not os.path.isdir(directory):
        return path
    target = filename.lower()
    for entry in os.listdir(directory):
        if entry.lower() == target:
            return os.path.join(directory, entry)
    for variant in _filename_variants(filename):
        if os.path.isfile(os.path.join(directory, variant)):
            return os.path.join(directory, variant)
        variant_target = variant.lower()
        for entry in os.listdir(directory):
            if entry.lower() == variant_target:
                return os.path.join(directory, entry)
    return path


def _files_identical(path_a, path_b):
    """True when both paths exist and have identical bytes."""
    if not (os.path.isfile(path_a) and os.path.isfile(path_b)):
        return False
    if os.path.abspath(path_a) == os.path.abspath(path_b):
        return True
    if os.path.getsize(path_a) != os.path.getsize(path_b):
        return False
    with open(path_a, 'rb') as fa, open(path_b, 'rb') as fb:
        while True:
            chunk_a = fa.read(65536)
            chunk_b = fb.read(65536)
            if chunk_a != chunk_b:
                return False
            if not chunk_a:
                return True


def resolve_star_glasses_path(eye_value):
    """Resolve Star Glasses overlay for an Eyes trait value.

    Naming convention (in order):
      1. memes/star_glasses/<Trait>.png   — preferred folder name matching the UI option
      2. memes/silvester_eyes/<Trait>.png — legacy Silvester pack folder
      3. memes/star_glasses.png           — generic overlay (same as other eye assets)

    Filenames must match Eyes trait values (case-insensitive via resolve_asset_path).
    Placeholder copies of the base Eyes layer are skipped so we fall through to the
    generic star_glasses.png instead of rendering no change.
    """
    base_eyes = resolve_asset_path(os.path.join(base_dir, 'Eyes', f"{eye_value}.png"))
    candidates = [
        os.path.join(base_dir, 'memes', 'star_glasses', f"{eye_value}.png"),
        os.path.join(base_dir, 'memes', 'silvester_eyes', f"{eye_value}.png"),
    ]
    for candidate in candidates:
        resolved = resolve_asset_path(candidate)
        if not os.path.isfile(resolved):
            continue
        if _files_identical(resolved, base_eyes):
            # Placeholder that was never replaced with a real star variant
            continue
        return resolved

    generic = resolve_asset_path(eyes_assets['star_glasses'])
    if os.path.isfile(generic):
        return generic

    # Last resort: a known generic copy shipped inside the legacy pack
    for fallback_name in ('Bored.png', 'Sunglasses.png', 'Scumbag.png'):
        for folder in ('star_glasses', 'silvester_eyes'):
            fallback = resolve_asset_path(
                os.path.join(base_dir, 'memes', folder, fallback_name)
            )
            if os.path.isfile(fallback) and not _files_identical(fallback, base_eyes):
                return fallback

    return generic

def get_image_file(trait_type, value):
    if value in special_assets:
        path = special_assets[value]
        print(f"Accessing special asset: {path}")
    elif value in mouth_assets:
        path = mouth_assets[value]
        print(f"Accessing mouth asset: {path}")
    elif value in eyes_assets:
        path = eyes_assets[value]
        print(f"Accessing eyes asset: {path}")
    elif value in hat_assets:
        path = hat_assets[value]
        print(f"Accessing hat asset: {path}")
    elif value in club_assets:
        path = club_assets[value]
        print(f"Accessing club asset: {path}")
    elif value in additional_assets:
        path = additional_assets[value]
        print(f"Accessing selfie asset: {path}")
    elif value:
        path = os.path.join(base_dir, trait_type, f"{value}.png")
    else:
        path = os.path.join(base_dir, "_blank.png")
        print(f"Accessing fallback asset: {path}")
    return resolve_asset_path(path)
    
from collections import OrderedDict

# In-memory LRU cache of downscaled RGBA layer PNGs for fast thumbnail compositing (?size=160|256|384).
# Compositing at 256x256 instead of 1000x1000 processes ~15x fewer pixels and avoids re-reading PNGs from disk.
LAYER_CACHE_MAX_BYTES = int(os.environ.get('LAYER_CACHE_MAX_BYTES', str(32 * 1024 * 1024)))
_layer_cache = OrderedDict()
_layer_cache_bytes = 0
_layer_lock = threading.Lock()


def load_layer_image(path, target_size=None):
    """Load an RGBA layer image; when target_size is set, cache the resized layer in RAM."""
    if not target_size:
        with Image.open(path) as raw:
            return raw.convert("RGBA")

    key = (path, target_size)
    with _layer_lock:
        hit = _layer_cache.get(key)
        if hit is not None:
            _layer_cache.move_to_end(key)
            return hit

    with Image.open(path) as raw:
        img = raw.convert("RGBA")
        if img.size != (target_size, target_size):
            img = img.resize((target_size, target_size), Image.LANCZOS)

    img_bytes = target_size * target_size * 4
    if img_bytes <= LAYER_CACHE_MAX_BYTES // 4:
        global _layer_cache_bytes
        with _layer_lock:
            old = _layer_cache.pop(key, None)
            if old is not None:
                _layer_cache_bytes -= old.width * old.height * 4
            _layer_cache[key] = img
            _layer_cache_bytes += img_bytes
            while _layer_cache_bytes > LAYER_CACHE_MAX_BYTES and _layer_cache:
                _, evicted = _layer_cache.popitem(last=False)
                _layer_cache_bytes -= evicted.width * evicted.height * 4
    return img


def add_asset(image, asset_type, asset_dict, target_size=None):
    asset_path = resolve_asset_path(asset_dict.get(asset_type, os.path.join(base_dir, '_blank.png')))
    try:
        asset_image = load_layer_image(asset_path, target_size)
        image.alpha_composite(asset_image, (0, 0))
    except FileNotFoundError:
        print(f"File not found: {asset_path}")
    except Exception as e:
        print(f"Error processing {asset_type}: {e}")
    return image
    
CLAIM_URL = 'https://afa-editor.app/claim'
CONTRACT_ADDRESS = '0xfAa0e99EF34Eae8b288CFEeAEa4BF4f5B5f2eaE7'
MINT_PROGRESS_API_URL = os.environ.get('MINT_PROGRESS_API_URL', 'https://afa-mint-progress.vercel.app/api/mints')
ETHERSCAN_API_KEY = os.environ.get('ETHERSCAN_API_KEY', '')
ETHERSCAN_V2_BASE = 'https://api.etherscan.io/v2/api'
OWNER_OF_SELECTOR = '6352211e'
DEFAULT_ETH_RPC_URLS = [
    'https://ethereum-rpc.publicnode.com',
    'https://eth.drpc.org',
    'https://1rpc.io/eth',
]
ETH_RPC_URLS = [
    url.strip()
    for url in [os.environ.get('ETH_RPC_URL', ''), *DEFAULT_ETH_RPC_URLS]
    if url and url.strip()
]


def load_minted_ids():
    db_path = os.path.join(os.path.dirname(__file__), 'afa_db.json')
    with open(db_path, 'r') as file:
        minted_apes = json.load(file)
    ordered = []
    id_set = set()
    for ape in minted_apes:
        token_id = str(ape.get('TOKENID', '')).strip()
        if not token_id or not token_id.isdigit() or token_id in id_set:
            continue
        id_set.add(token_id)
        ordered.append(token_id)
    return ordered, id_set


def fetch_minted_ids_from_chain():
    if not ETHERSCAN_API_KEY:
        return None

    params = urllib.parse.urlencode({
        'module': 'account',
        'action': 'tokennfttx',
        'contractaddress': CONTRACT_ADDRESS,
        'page': 1,
        'offset': 10000,
        'startblock': 0,
        'endblock': 999999999,
        'sort': 'asc',
        'chainid': 1,
        'apikey': ETHERSCAN_API_KEY,
    })
    url = f'https://api.etherscan.io/v2/api?{params}'

    try:
        with urllib.request.urlopen(url, timeout=30) as response:
            data = json.load(response)
        if data.get('status') != '1':
            print(f"Etherscan mint sync failed: {data.get('message')}")
            return None

        ordered = []
        id_set = set()
        transactions = sorted(data.get('result') or [], key=lambda tx: int(tx.get('timeStamp', 0)))
        for tx in transactions:
            token_id = str(tx.get('tokenID', '')).strip()
            if not token_id or not token_id.isdigit() or token_id in id_set:
                continue
            id_set.add(token_id)
            ordered.append(token_id)
        return ordered, id_set
    except Exception as error:
        print(f"Etherscan mint sync error: {error}")
        return None


def fetch_minted_ids_from_progress():
    """Fetch authoritative mint list from afa-mint-progress (Alchemy webhook + backfill)."""
    if not MINT_PROGRESS_API_URL:
        return None
    try:
        req = urllib.request.Request(
            MINT_PROGRESS_API_URL,
            headers={
                'Accept': 'application/json',
                'User-Agent': 'afa-editor-backend/1.0',
            },
        )
        with urllib.request.urlopen(req, timeout=8) as response:
            data = json.load(response)
        raw_minted = data.get('minted')
        count = data.get('count')
        if not isinstance(raw_minted, list) or not isinstance(count, int) or len(raw_minted) != count:
            return None
        ordered = []
        id_set = set()
        for raw_id in raw_minted:
            token_id = str(raw_id).strip()
            if not token_id.isdigit() or token_id in id_set:
                continue
            id_set.add(token_id)
            ordered.append(token_id)
        return ordered, id_set
    except Exception as error:
        print(f"Mint progress sync error: {error}")
        return None


def _merge_minted_ids(base_order, base_set, incoming_order, incoming_set):
    """Union mint sets (mints are permanent) while preserving newest-known ordering."""
    merged_set = set(base_set) | set(incoming_set)
    merged_order = list(incoming_order)
    seen = set(incoming_order)
    for token_id in base_order:
        if token_id not in seen:
            seen.add(token_id)
            merged_order.append(token_id)
    return merged_order, merged_set


def init_minted_ids():
    local_order, local_set = load_minted_ids()
    merged_order, merged_set = local_order, local_set

    progress_mints = fetch_minted_ids_from_progress()
    if progress_mints:
        merged_order, merged_set = _merge_minted_ids(merged_order, merged_set, *progress_mints)

    chain_mints = fetch_minted_ids_from_chain()
    if chain_mints:
        merged_order, merged_set = _merge_minted_ids(merged_order, merged_set, *chain_mints)

    return merged_order, merged_set


minted_ids_order, minted_ids = init_minted_ids()

_mint_sync_lock = threading.Lock()
_last_chain_sync_at = time.time()
CHAIN_SYNC_COOLDOWN_SECONDS = 30
_owner_of_cache = {}
_transfers_cache = {'expires': 0.0, 'result': None}
_CHAIN_PROXY_CACHE_MAX = 4000


def sync_minted_ids_from_chain(force=False):
    """Refresh in-memory mint cache from mint-progress + Etherscan, unioning so mints are never lost."""
    global minted_ids_order, minted_ids, _last_chain_sync_at

    now = time.time()
    if not force and (now - _last_chain_sync_at) < CHAIN_SYNC_COOLDOWN_SECONDS:
        return False

    with _mint_sync_lock:
        now = time.time()
        if not force and (now - _last_chain_sync_at) < CHAIN_SYNC_COOLDOWN_SECONDS:
            return False

        if force:
            with _unminted_lock:
                _unminted_seen.clear()

        prev_len = len(minted_ids)
        updated_order, updated_set = minted_ids_order, minted_ids

        progress_mints = fetch_minted_ids_from_progress()
        if progress_mints:
            updated_order, updated_set = _merge_minted_ids(updated_order, updated_set, *progress_mints)

        chain_mints = fetch_minted_ids_from_chain()
        if chain_mints:
            updated_order, updated_set = _merge_minted_ids(updated_order, updated_set, *chain_mints)

        _last_chain_sync_at = time.time()
        if len(updated_set) > prev_len:
            minted_ids_order = updated_order
            minted_ids = updated_set
            with _unminted_lock:
                for token_id in updated_set:
                    _unminted_seen.pop(token_id, None)
            print(f"Mint sync updated cache: {len(minted_ids)} tokens")
            return True
        return False


def reload_minted_ids_from_disk():
    """Pick up newly added mints from afa_db.json without a server restart."""
    global minted_ids_order, minted_ids
    order, id_set = load_minted_ids()
    if len(id_set) > len(minted_ids):
        minted_ids_order = order
        minted_ids = id_set
        print(f"Mint reload from disk: {len(minted_ids)} tokens")
        return True
    return False


def refresh_mint_cache(force=False):
    return sync_minted_ids_from_chain(force=force) or reload_minted_ids_from_disk()


def check_token_minted_on_chain_via_rpc(token_id):
    """Check mint status via public Ethereum JSON-RPC (ownerOf)."""
    normalized = normalize_token_id(token_id)
    if not normalized:
        return False

    token_hex = hex(int(normalized))[2:].zfill(64)
    payload = json.dumps({
        'jsonrpc': '2.0',
        'method': 'eth_call',
        'params': [{
            'to': CONTRACT_ADDRESS,
            'data': f'0x{OWNER_OF_SELECTOR}{token_hex}',
        }, 'latest'],
        'id': 1,
    }).encode()

    for rpc_url in ETH_RPC_URLS:
        try:
            request = urllib.request.Request(
                rpc_url,
                data=payload,
                headers={
                    'Content-Type': 'application/json',
                    'User-Agent': 'afa-editor/1.0',
                },
            )
            with urllib.request.urlopen(request, timeout=10) as response:
                data = json.load(response)

            if data.get('error'):
                continue

            owner_hex = str(data.get('result') or '')
            if len(owner_hex) >= 42 and owner_hex != '0x' and owner_hex.lower().strip('0x') != '':
                return True
        except Exception as error:
            print(f'RPC mint check failed via {rpc_url} for {normalized}: {error}')

    return False


def check_token_minted_via_eth_call(token_id):
    """Check a single token via Etherscan V2 proxy eth_call (ownerOf)."""
    if not ETHERSCAN_API_KEY:
        return check_token_minted_on_chain_via_rpc(token_id)

    normalized = normalize_token_id(token_id)
    if not normalized:
        return False

    token_hex = hex(int(normalized))[2:].zfill(64)
    params = urllib.parse.urlencode({
        'chainid': 1,
        'module': 'proxy',
        'action': 'eth_call',
        'to': CONTRACT_ADDRESS,
        'data': f'0x{OWNER_OF_SELECTOR}{token_hex}',
        'tag': 'latest',
        'apikey': ETHERSCAN_API_KEY,
    })
    url = f'{ETHERSCAN_V2_BASE}?{params}'

    try:
        with urllib.request.urlopen(url, timeout=15) as response:
            data = json.load(response)
        if data.get('status') == '0':
            print(f"Etherscan ownerOf check failed for {normalized}: {data.get('result') or data.get('message')}")
            return check_token_minted_on_chain_via_rpc(normalized)

        owner_hex = str(data.get('result') or '')
        return len(owner_hex) >= 42 and owner_hex != '0x' and owner_hex.lower().strip('0x') != ''
    except Exception as error:
        print(f"Etherscan ownerOf check error for {token_id}: {error}")
        return check_token_minted_on_chain_via_rpc(normalized)


def fetch_slim_token_transfers():
    """Etherscan NFT transfers reduced to the fields the editor gallery uses."""
    if not ETHERSCAN_API_KEY:
        return None

    params = urllib.parse.urlencode({
        'module': 'account',
        'action': 'tokennfttx',
        'contractaddress': CONTRACT_ADDRESS,
        'page': 1,
        'offset': 10000,
        'startblock': 0,
        'endblock': 999999999,
        'sort': 'asc',
        'chainid': 1,
        'apikey': ETHERSCAN_API_KEY,
    })
    url = f'{ETHERSCAN_V2_BASE}?{params}'

    try:
        with urllib.request.urlopen(url, timeout=30) as response:
            data = json.load(response)
        if data.get('status') != '1' or not isinstance(data.get('result'), list):
            print(f"Etherscan transfer proxy failed: {data.get('message')}")
            return []
        return [
            {'tokenID': tx.get('tokenID'), 'timeStamp': tx.get('timeStamp')}
            for tx in data['result']
            if isinstance(tx, dict)
        ]
    except Exception as error:
        print(f"Etherscan transfer proxy error: {error}")
        return None


def remember_minted_token(token_id):
    global minted_ids_order, minted_ids
    normalized = normalize_token_id(token_id)
    if not normalized:
        return
    with _unminted_lock:
        _unminted_seen.pop(normalized, None)
    if normalized in minted_ids:
        return
    minted_ids.add(normalized)
    minted_ids_order.append(normalized)


def normalize_token_id(token_id):
    if token_id is None:
        return None
    normalized = str(token_id).strip()
    return normalized if normalized.isdigit() else None


# Perf: an unminted ape's picker fires ~40 preview renders; each used to force a full chain sync
# + an ownerOf RPC call (5-12 s, and public RPCs answer 429). Remember "not minted" briefly.
UNMINTED_TTL = 15
_unminted_seen = {}
_unminted_lock = threading.Lock()


def is_minted(token_id, force=False):
    normalized = normalize_token_id(token_id)
    if not normalized:
        return False
    if normalized in minted_ids:
        return True
    now = time.time()
    if not force:
        with _unminted_lock:
            seen = _unminted_seen.get(normalized)
        if seen and now - seen < UNMINTED_TTL:
            return False
    refresh_mint_cache(force=force)
    if normalized in minted_ids:
        return True
    if check_token_minted_via_eth_call(normalized):
        remember_minted_token(normalized)
        return True
    with _unminted_lock:
        if len(_unminted_seen) > 20000:
            _unminted_seen.clear()
        _unminted_seen[normalized] = now
    return False


CACHE_NO_STORE = 'no-store'


def json_error(body, status):
    response = jsonify(body)
    response.headers['Cache-Control'] = CACHE_NO_STORE
    return response, status


def not_minted_response(token_id):
    return json_error({
        'error': 'Token not minted',
        'code': 'NOT_MINTED',
        'tokenId': normalize_token_id(token_id),
        'claimUrl': CLAIM_URL,
    }, 403)

# Modify this function to return a list of elite token IDs as strings
def load_elite_ids():
    elite_path = os.path.join(os.path.dirname(__file__), 'elite.json')
    with open(elite_path, 'r') as file:
        elite_data = json.load(file)
    return [str(item['TOKENID']) for item in elite_data]

elite_ids = load_elite_ids()

# Modify this function to return a list of dubai token IDs as strings
def load_dubai_ids():
    dubai_path = os.path.join(os.path.dirname(__file__), 'dubai.json')
    with open(dubai_path, 'r') as file:
        dubai_data = json.load(file)
    return [str(item['TOKENID']) for item in dubai_data]

dubai_ids = load_dubai_ids()


def compose_ape(ape_id, data, asset_type, second_asset_type, third_asset_type, mouth_asset_type, hat_asset_type, eyes_asset_type, club_asset_type, target_size=None):
    by_id = data.get("_by_id") if isinstance(data, dict) else None
    ape = by_id.get(str(ape_id)) if by_id is not None else next((item for item in data["apes"] if str(item["id"]) == str(ape_id)), None)
    if not ape:
        print(f"No ape found with id: {ape_id}")
        return None

    # Selfie is head-only: skip clothes and hand. Mouth, hat, and eyes stay selectable.
    if third_asset_type == 'selfie':
        asset_type = ''
        second_asset_type = ''
        print(f"Selfie mode: skipping clothes and hand for ape {ape_id}")

    # Fast-path: composite directly at target thumbnail size (e.g. 256x256) for standard renders,
    # falling back to full 1000x1000 for scaled/framed canvas modes.
    fast_size = (
        target_size
        if (
            target_size in THUMB_SIZES
            and third_asset_type not in ('vintage_frame', 'small_ape')
            and club_asset_type != 'elite'
        )
        else None
    )
    canvas_size = fast_size or 1000

    attributes = ape["metadata"]["attributes"]
    final_image = Image.new("RGBA", (canvas_size, canvas_size), (255, 255, 255, 0))
    
    layers = {}
    determined_clothes_path = None # Initialize determined clothes path

    # Check if elite asset is selected
    is_elite_selected = club_asset_type == 'elite'
    # Check if dubai asset is selected
    is_dubai_selected = club_asset_type == 'dubai'

    
    # Flags for asset additions
    clothes_added = False
    mouth_added = False
    hat_added = False
    background_transparent = False
    head_added = False
    eyes_added = False
    frame_selected = third_asset_type == 'vintage_frame'

    has_blue_beams = any(attr["trait_type"] == "Eyes" and attr["value"] == "Blue Beams" for attr in attributes)
        
    has_multicolor_smile = any(attr["trait_type"] == "Mouth" and attr["value"] == "Grin Multicolored" for attr in attributes)
    has_diamond_smile = any(attr["trait_type"] == "Mouth" and attr["value"] == "Grin Diamond Grill" for attr in attributes)
    has_gold_smile = any(attr["trait_type"] == "Mouth" and attr["value"] == "Grin Gold Grill" for attr in attributes)
    has_unshaven_mouth = any(attr["trait_type"] == "Mouth" and attr["value"] in {
        "Bored Unshaven Bubblegum",
        "Bored Unshaven Cigar",
        "Bored Unshaven Cigarette",
        "Bored Unshaven Dagger",
        "Bored Unshaven Kazoo",
        "Bored Unshaven Party horn",
        "Bored Unshaven Pipe",
        "Bored Unshaven Pizza",
        "Bored Unshaven"
    } for attr in attributes)

    specific_hats = {
        "mindfully_bored_cap",
        "Short Mohawk",
        "Girl's Hair Pink",
        "Girl's Hair Short",
        "Commie Hat",
        "Laurel Wreath",
        "christmas_hat",
        "christmas_hat2",
        "christmas_hat3",
        "plunger"
    }

    has_crazy_eyes = any(attr["trait_type"] == "Eyes" and attr["value"] == "Crazy" for attr in attributes)
    has_specific_hat = any(attr["trait_type"] == "Hat" and attr["value"] in specific_hats for attr in attributes)
    
    # Check if the selected hat asset is in the specific hats list
    has_selected_specific_hat = hat_asset_type in specific_hats

    # Resize the composed ape (excluding background) if elite asset is selected
    if is_elite_selected:
        ape_composed = final_image.copy()
        ape_composed = ape_composed.resize((int(1000 * 0.7), int(1000 * 0.7)), Image.ANTIALIAS)
        final_image.paste(ape_composed, (int(1000 * 0.15), int(1000 * 0.15)), ape_composed)

    # Determine the specific '                                                                                                                              ' asset based on conditions
    specific_smile = None
    if has_multicolor_smile:
        specific_smile = 'multicolor_smile'
    elif has_diamond_smile:
        specific_smile = 'diamond_smile'
    elif has_gold_smile:
        specific_smile = 'gold_smile'
    elif has_unshaven_mouth:
        specific_smile = 'unshaven_smile'
    
    apechain_grin = None
    if has_unshaven_mouth:
        apechain_grin = 'apechain_grin_unshaven'
    
    # Map fur values to head and hoodie assets
    fur_to_head_map = {
        'Black': ('head_black', 'hoodie_black'),
        'Blue': ('head_blue', 'hoodie_blue'),
        'Brown': ('head_brown', 'hoodie_brown'),
        'Cheetah': ('head_cheetah', 'hoodie_brown'),
        'Cream': ('head_cream', 'hoodie_cream'),
        'Dark Brown': ('head_dark_brown', 'hoodie_dark_brown'),
        'Death Bot': ('head_death_bot', 'hoodie_death_bot'),
        'Dmt': ('head_dmt', 'hoodie_dmt'),
        'DMT': ('head_dmt', 'hoodie_dmt'),
        'Golden Brown': ('head_golden_brown', 'hoodie_golden_brown'),
        'Gray': ('head_gray', 'hoodie_gray'),
        'Noise': ('head_noise', 'hoodie_noise'),
        'Pink': ('head_pink', 'hoodie_pink'),
        'Red': ('head_red', 'hoodie_red'),
        'Robot': ('head_robot', 'hoodie_robot'),
        'Solid Gold': ('head_solid_gold', 'hoodie_solid_gold'),
        'Tan': ('head_tan', 'hoodie_tan'),
        'Trippy': ('head_trippy', 'hoodie_trippy'),
        'White': ('head_white', 'hoodie_white'),
        'Zombie': ('head_zombie', 'hoodie_zombie'),
    }
    
    # Get the fur value from attributes
    fur_value = next((attr["value"] for attr in attributes if attr["trait_type"] == "Fur"), None)
    
    # Look up head and hoodie assets, with case-insensitive fallback
    specific_head = None
    hoodie_head = None
    
    if fur_value:
        if fur_value in fur_to_head_map:
            specific_head, hoodie_head = fur_to_head_map[fur_value]
        else:
            # Case-insensitive fallback
            fur_value_lower = fur_value.lower()
            for key, (head, hoodie) in fur_to_head_map.items():
                if key.lower() == fur_value_lower:
                    specific_head, hoodie_head = head, hoodie
                    print(f"Fur value '{fur_value}' matched via case-insensitive lookup to '{key}'")
                    break
        
        if specific_head is None:
            print(f"Warning: Unknown fur type '{fur_value}' for ape {ape_id}, selfie head may not display correctly")
    
    # Legacy boolean flags for backward compatibility with other code paths
    has_robot_fur = fur_value in ('Robot',)
    has_death_bot_fur = fur_value in ('Death Bot',)


    specific_tree = None
    if has_unshaven_mouth:
        specific_tree = 'tree_unshaven'
    
    # --- Determine the definitive Clothes path BEFORE the loop --- START
    original_clothes_value = next((attr["value"] for attr in attributes if attr["trait_type"] == "Clothes"), None)

    if third_asset_type == 'selfie':
        determined_clothes_path = None  # Skip clothes entirely for selfie mode
        print(f"Clothes determined: Selfie mode - skipping clothes composite")
    elif second_asset_type == 'naked':
        determined_clothes_path = special_assets.get('naked')
        print(f"Clothes determined: Naked ({determined_clothes_path})")
    elif second_asset_type in special_assets:
        determined_clothes_path = special_assets.get(second_asset_type)
        print(f"Clothes determined: Special Asset '{second_asset_type}' ({determined_clothes_path})")
    elif original_clothes_value:
        # Use original clothes if no valid special asset is selected
        determined_clothes_path = get_image_file("Clothes", original_clothes_value)
        print(f"Clothes determined: Original '{original_clothes_value}' ({determined_clothes_path})")
    else:
        # Fallback to blank if no original clothes and no valid selection
        determined_clothes_path = os.path.join(base_dir, "_blank.png")
        print(f"Clothes determined: Fallback Blank ({determined_clothes_path})")
    # --- Determine the definitive Clothes path BEFORE the loop --- END

    # Loop through attributes and compose image
    for attribute in attributes:
        trait_type = attribute["trait_type"]
        value = attribute["value"]

    
        # --- Skip processing original Clothes trait here --- 
        if trait_type == "Clothes":
            continue # We handle clothes separately after Fur
        # --- END Skip --- 

        if trait_type == "Background" and third_asset_type == 'transparent':
            print("Applying transparent background")
            image_path = additional_assets['transparent']
            background_transparent = True
        elif trait_type == "Background" and third_asset_type == 'selfie':
            print("Applying transparent background")
            image_path = additional_assets['selfie']
        elif trait_type == "Fur" and third_asset_type == 'selfie':
            if specific_head and specific_head in additional_assets:
                image_path = additional_assets[specific_head]
                print(f"Selfie: Applying head asset '{specific_head}' for fur '{fur_value}'")
            else:
                image_path = additional_assets.get('transparent')
                print(f"Selfie: No head asset for fur '{fur_value}', specific_head='{specific_head}', using transparent")
            head_added = True
        elif trait_type == "Fur" and second_asset_type == 'singe_hoodie':
            image_path = additional_assets[hoodie_head if hoodie_head in additional_assets else 'transparent']
        elif trait_type == "Fur" and second_asset_type == 'singe_hoodie_glow':
            image_path = additional_assets[hoodie_head if hoodie_head in additional_assets else 'transparent']
        elif trait_type == "Hat" and second_asset_type == 'singe_hoodie':
            image_path = additional_assets['transparent']
        elif trait_type == "Hat" and second_asset_type == 'singe_hoodie_glow':
            image_path = additional_assets['transparent']
        elif trait_type == "Earring" and second_asset_type == 'singe_hoodie':
            image_path = additional_assets['transparent']
        elif trait_type == "Earring" and second_asset_type == 'singe_hoodie_glow':
            image_path = additional_assets['transparent']
        elif trait_type == "Background" and second_asset_type == 'singe_hoodie_glow':
            image_path = additional_assets['background_glow']
        elif trait_type == "Background" and third_asset_type == 'top_trader':
            image_path = additional_assets['tt_background']
        elif trait_type == "Background" and third_asset_type == 'top_trader_red':
            image_path = additional_assets['tt_background_red']
        elif third_asset_type == 'magic_eden':
            image_path = additional_assets['magic_eden_front']
        elif trait_type == "Background" and club_asset_type == 'elite':
            # If elite asset is selected, use a black background
            print("Applying black background for elite asset")
            image_path = additional_assets['transparent']  # Use transparent as placeholder
            background_black = True
        elif trait_type == "Hat" and club_asset_type == 'dubai':
            # If dubai asset is selected, use a black background
            print("Replacing the Hat for dubai asset")
            image_path = additional_assets['transparent']  # Use transparent as placeholder
        elif trait_type == "Mouth" and club_asset_type == 'dubai':
            print(f"Replacing clothes with special asset: {mouth_asset_type}")
            # If dubai asset is selected, use a black background
            print("Overlay mouth layer")
            image_path = os.path.join(base_dir, 'Mouth', f"{value}.png")
        elif trait_type == "Background" and not background_transparent:
            image_path = get_image_file(trait_type, value)
        elif trait_type == "Clothes" and second_asset_type in special_assets and not clothes_added:
            print(f"Replacing clothes with special asset: {second_asset_type}")
            image_path = special_assets[second_asset_type]
            clothes_added = True
        elif trait_type == "Eyes":
            if eyes_asset_type == 'star_glasses':
                # Prefer memes/star_glasses/<Trait>.png; fall back to legacy silvester_eyes/
                # and finally the generic star_glasses.png overlay.
                image_path = resolve_star_glasses_path(value)
                print(f"Applying star glasses for Eyes={value}: {image_path}")
            elif eyes_asset_type in eyes_assets and not eyes_added:
                print(f"Replacing Eyes with eyes asset: {eyes_asset_type}")
                image_path = eyes_assets[eyes_asset_type]
            else:
                # Fetch eyes from the regular eyes folder
                image_path = os.path.join(base_dir, 'Eyes', f"{value}.png")
            eyes_added = True
        elif trait_type == "Hat" and hat_asset_type in hat_assets and not hat_added:
            print(f"Replacing hat with hat asset: {hat_asset_type}")
            image_path = hat_assets[hat_asset_type]
            hat_added = True
        elif trait_type == "Clothes" and third_asset_type == 'selfie':
            print("Applying no Clothes")
            image_path = additional_assets['selfie']
            head_added = True
        elif trait_type == "Clothes"and third_asset_type == 'selfie' and clothes_added:
            print("Applying no Clothes")
            image_path = additional_assets['selfie']
            head_added = True
        elif trait_type == "Mouth" and not mouth_added:
            if mouth_asset_type == 'apechain_grin':
                image_path = mouth_assets[apechain_grin if apechain_grin in mouth_assets else 'apechain_grin']
            elif mouth_asset_type == 'big_smile':
                image_path = mouth_assets[specific_smile if specific_smile in mouth_assets else 'big_smile']
            elif mouth_asset_type == 'doodles_rainbow':
                image_path = mouth_assets['doodles_rainbow']
            elif mouth_asset_type == 'lollipop':
                image_path = mouth_assets['lollipop']
            elif mouth_asset_type == 'banana_punch_gm':
                image_path = mouth_assets['banana_punch_gm']
            elif mouth_asset_type == 'banana_smile':
                image_path = mouth_assets['banana_smile']
            else:
                image_path = get_image_file(trait_type, value)
        else:
            image_path = get_image_file(trait_type, value)

        resolved_path = resolve_asset_path(image_path)
        try:
            layers[trait_type] = load_layer_image(resolved_path, fast_size)
        except FileNotFoundError:
            print(f"File not found for trait_type {trait_type}, value {value}: {resolved_path}")

    # Custom hat overlays are selected in the editor even when the ape has no Hat trait.
    if (
        hat_asset_type in hat_assets
        and not hat_added
        and second_asset_type not in ('singe_hoodie', 'singe_hoodie_glow')
        and club_asset_type != 'dubai'
    ):
        hat_path = resolve_asset_path(hat_assets[hat_asset_type])
        try:
            layers['Hat'] = load_layer_image(hat_path, fast_size)
            hat_added = True
            print(f"Applied custom hat overlay: {hat_asset_type}")
        except FileNotFoundError:
            print(f"Custom hat asset file not found: {hat_path}")

    # Composite base layers (Background, Fur)
    for layer_type in ['Background', 'Fur']: 
        if layer_type in layers:
            final_image.alpha_composite(layers[layer_type], (0, 0))

    # --- Explicitly composite the determined Clothes layer --- START
    if determined_clothes_path:
        resolved_clothes_path = resolve_asset_path(determined_clothes_path)
        try:
            img = load_layer_image(resolved_clothes_path, fast_size)
            final_image.alpha_composite(img, (0, 0))
        except FileNotFoundError:
             print(f"Clothes file not found during explicit composite: {resolved_clothes_path}")
        except Exception as e:
            print(f"Error compositing determined clothes {resolved_clothes_path}: {e}")
    # --- Explicitly composite the determined Clothes layer --- END

    # Composite remaining layers (Eyes, Earring, Hat, Mouth).
    # Selfie still needs these (horns, eyes). Only clothes are skipped above.
    # For Blue Beams: skip Eyes here, composite after Hat so beams are in front.
    for layer_type in ['Eyes', 'Earring', 'Hat', 'Mouth']:
        if layer_type == 'Eyes' and has_blue_beams and not eyes_asset_type:
            continue  # Blue Beams eyes will be composited after Hat
        if layer_type in layers:
            final_image.alpha_composite(layers[layer_type], (0, 0))
    
    # Blue Beams: composite native Eyes layer AFTER Hat so beams appear in front of caps
    if has_blue_beams and not eyes_asset_type and 'Eyes' in layers:
        final_image.alpha_composite(layers['Eyes'], (0, 0))

    if has_crazy_eyes and (has_specific_hat or has_selected_specific_hat):
        crazy_left_eye_path = resolve_asset_path(os.path.join(base_dir, "Special Cases/Eyes/Crazy Left Eye.png"))
        try:
            crazy_left_eye = load_layer_image(crazy_left_eye_path, fast_size)
            final_image.alpha_composite(crazy_left_eye, (0, 0))
        except FileNotFoundError:
            print(f"File not found for Crazy Left Eye: {crazy_left_eye_path}")

    if (has_robot_fur or has_death_bot_fur) and second_asset_type ==  'singe_hoodie':
        hoodie_path = resolve_asset_path(special_assets['singe_hoodie_robot'])
        try:
            hoodie = load_layer_image(hoodie_path, fast_size)
            final_image.alpha_composite(hoodie, (0, 0))
        except FileNotFoundError:
            print(f"File not found for Crazy Left Eye: {hoodie_path}")
    if (has_robot_fur or has_death_bot_fur) and second_asset_type ==  'singe_hoodie_glow':
        hoodie_glow_path = resolve_asset_path(special_assets['singe_hoodie_glow_robot'])
        try:
            hoodie = load_layer_image(hoodie_glow_path, fast_size)
            final_image.alpha_composite(hoodie, (0, 0))
        except FileNotFoundError:
            print(f"File not found for Crazy Left Eye: {hoodie_glow_path}")

    # Blue Beams special overlay: only apply if no custom eyes are selected.
    # Blue Beams renders AFTER Hat so the beams appear IN FRONT of caps/hats.
    if has_blue_beams and not eyes_asset_type:
        blue_beams_path = resolve_asset_path(os.path.join(base_dir, "Special Cases/Eyes/Blue Beams.png"))
        try:
            blue_beams = load_layer_image(blue_beams_path, fast_size)
            final_image.alpha_composite(blue_beams, (0, 0))
        except FileNotFoundError:
            print(f"File not found for Blue Beams: {blue_beams_path}")

    # Composite all the layers onto the final image
    for layer_type in ['Mouth']:
        if layer_type in layers:
            final_image.alpha_composite(layers[layer_type], (0, 0))

    # Apply elite asset logic
    if is_elite_selected:
        # Resize to 70% and set black background
        resized_ape = final_image.resize((int(1000 * 0.7), int(1000 * 0.7)), Image.ANTIALIAS)
        final_image = Image.new("RGBA", (1000, 1000), (0, 0, 0, 255))
        final_image.paste(resized_ape, (int(1000 * 0.15), int(1000 * 0.15)), resized_ape)

    # Add club asset if it wasn't added and is selected
    if club_asset_type in club_assets:
        print(f"Adding selected club asset: {club_asset_type}")
        add_asset(final_image, club_asset_type, club_assets, target_size=fast_size)
    # Add Dubai asset if it is selected
    if is_dubai_selected:
        print(f"Adding Dubai asset: {club_assets['dubai']}")
        add_asset(final_image, 'dubai', club_assets, target_size=fast_size)
    # Composite all the layers onto the final image
        for layer_type in ['Mouth']:
            if layer_type in layers:
                final_image.alpha_composite(layers[layer_type], (0, 0))

    # Add main asset if specified
    if asset_type in main_assets:
        print(f"Adding main asset: {asset_type}")
        add_asset(final_image, asset_type, main_assets, target_size=fast_size)

    # Add third asset if specified
    if third_asset_type in additional_assets and not frame_selected:
        print(f"Adding third asset: {third_asset_type}")
        add_asset(final_image, third_asset_type, additional_assets, target_size=fast_size)

    if frame_selected:
        print("Applying vintage frame overlay")
        try:
            scaled_content = final_image.resize(
                (int(final_image.width * 0.5), int(final_image.height * 0.5)),
                Image.LANCZOS
            )
            framed_canvas = Image.new("RGBA", (1000, 1000), (255, 255, 255, 0))
            offset_x = (framed_canvas.width - scaled_content.width) // 2
            offset_y = (framed_canvas.height - scaled_content.height) // 2
            framed_canvas.paste(scaled_content, (offset_x, offset_y), scaled_content)
            with Image.open(additional_assets['vintage_frame']).convert("RGBA") as frame_overlay:
                framed_canvas.alpha_composite(frame_overlay, (0, 0))
            final_image = framed_canvas
        except FileNotFoundError:
            print(f"Vintage frame asset not found: {additional_assets['vintage_frame']}")
        except Exception as e:
            print(f"Error applying vintage frame: {e}")

    if third_asset_type == 'small_ape':
        ape_only = Image.new("RGBA", (1000, 1000), (255, 255, 255, 0))
        for layer_type in ['Fur', 'Eyes', 'Earring', 'Hat', 'Mouth']:
            if layer_type in layers:
                ape_only.alpha_composite(layers[layer_type], (0, 0))
        if determined_clothes_path:
            try:
                with Image.open(resolve_asset_path(determined_clothes_path)).convert("RGBA") as clothes_img:
                    ape_only.alpha_composite(clothes_img, (0, 0))
            except FileNotFoundError:
                pass

        bbox = ape_only.getbbox()
        if bbox:
            ape_only = ape_only.crop(bbox)
        target_h = 340
        scale = target_h / ape_only.height
        resized_width = max(1, int(ape_only.width * scale))
        resized_height = max(1, int(ape_only.height * scale))
        resample = getattr(Image, 'Resampling', Image).LANCZOS
        resized_ape = ape_only.resize((resized_width, resized_height), resample)

        canvas = Image.new("RGBA", (1000, 1000), (255, 255, 255, 0))
        if 'Background' in layers:
            canvas.alpha_composite(layers['Background'], (0, 0))
        position_x = (canvas.width - resized_width) // 2
        position_y = canvas.height - resized_height
        canvas.paste(resized_ape, (position_x, position_y), resized_ape)
        final_image = canvas


    return final_image
    

@app.route('/api/og-preview', methods=['GET'])
def og_preview():
    """Minimal HTML with Open Graph tags for social link previews (Discord, Twitter, etc.)."""
    token_id = normalize_token_id(request.args.get('tokenId'))
    query_string = request.query_string.decode('utf-8')
    canonical_url = f'{SITE_URL}/{f"?{query_string}" if query_string else ""}'

    title = 'AFA Editor'
    description = 'Change your perspective with Ape Facing Apes'
    og_image = DEFAULT_OG_IMAGE
    image_width = DEFAULT_OG_IMAGE_WIDTH
    image_height = DEFAULT_OG_IMAGE_HEIGHT

    if token_id:
        if is_minted(token_id):
            title = f'AFA #{token_id}'
            description = f'Customize Ape Facing Apes #{token_id} with new perspectives'
            og_image = f'{API_URL}/api/get-asset?{query_string}' if query_string else f'{API_URL}/api/get-asset?tokenId={token_id}&assetType=AFA'
            image_width = '1000'
            image_height = '1000'
        else:
            title = f'AFA Editor – #{token_id}'
            description = 'Change your perspective with Ape Facing Apes'

    html = f'''<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>{escape(title)}</title>
  <meta name="description" content="{escape(description)}" />
  <link rel="canonical" href="{escape(canonical_url)}" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="AFA Editor" />
  <meta property="og:title" content="{escape(title)}" />
  <meta property="og:description" content="{escape(description)}" />
  <meta property="og:url" content="{escape(canonical_url)}" />
  <meta property="og:image" content="{escape(og_image)}" />
  <meta property="og:image:width" content="{image_width}" />
  <meta property="og:image:height" content="{image_height}" />
  <meta property="og:image:alt" content="{escape(title)}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="{escape(title)}" />
  <meta name="twitter:description" content="{escape(description)}" />
  <meta name="twitter:image" content="{escape(og_image)}" />
  <meta name="twitter:image:alt" content="{escape(title)}" />
</head>
<body></body>
</html>'''
    return Response(html, mimetype='text/html; charset=utf-8')


@app.route('/api/chain/owner-of', methods=['GET'])
def chain_owner_of():
    """Local/App Engine stand-in for the Vercel /api/chain/owner-of function."""
    token_id = normalize_token_id(request.args.get('tokenId'))
    if not token_id or len(token_id) > 5:
        return jsonify({'error': 'tokenId required'}), 400

    now = time.time()
    cached = _owner_of_cache.get(token_id)
    if cached and cached['expires'] > now:
        minted = cached['minted']
    else:
        minted = bool(check_token_minted_via_eth_call(token_id))
        if len(_owner_of_cache) >= _CHAIN_PROXY_CACHE_MAX:
            _owner_of_cache.clear()
        _owner_of_cache[token_id] = {
            'minted': minted,
            'expires': now + (600 if minted else 30),
        }

    response = jsonify({'tokenId': token_id, 'minted': minted})
    if minted:
        response.headers['Cache-Control'] = 'public, max-age=60, s-maxage=600, stale-while-revalidate=3600'
    else:
        response.headers['Cache-Control'] = 'public, max-age=15, s-maxage=30, stale-while-revalidate=120'
    return response


@app.route('/api/chain/transfers', methods=['GET'])
def chain_transfers():
    """Local/App Engine stand-in for the Vercel /api/chain/transfers function."""
    now = time.time()
    if _transfers_cache['result'] is not None and _transfers_cache['expires'] > now:
        result = _transfers_cache['result']
    else:
        result = fetch_slim_token_transfers()
        if result is None:
            return jsonify({'error': 'Chain proxy is not configured'}), 500
        _transfers_cache['result'] = result
        _transfers_cache['expires'] = now + (60 if result else 15)

    response = jsonify({'result': result})
    response.headers['Cache-Control'] = 'public, max-age=30, s-maxage=60, stale-while-revalidate=300'
    return response


@app.route('/api/is-minted', methods=['GET'])
def check_is_minted():
    token_id = request.args.get('tokenId')
    normalized = normalize_token_id(token_id)
    if not normalized:
        return jsonify({'error': 'tokenId required'}), 400
    return jsonify({'tokenId': normalized, 'minted': is_minted(normalized)})


@app.route('/api/minted-token-ids', methods=['GET'])
def get_minted_token_ids():
    try:
        force_refresh = request.args.get('refresh') == '1'
        refresh_mint_cache(force=force_refresh)
        # JSON append order matches mint chronology; return newest first for the gallery.
        return jsonify(list(reversed(minted_ids_order)))
    except Exception as e:
        app.logger.error(f"Error in get_minted_token_ids: {e}")
        return jsonify({'error': 'Internal Server Error'}), 500



# ---- Render performance (cache + thumbnails) ------------------------------------------
# db.json (~8 MB) used to be parsed on every render; keep it in memory (reload if the file changes).
_db_cache = {'mtime': None, 'data': None}
_db_lock = threading.Lock()


def load_db():
    path = os.path.join(os.path.dirname(__file__), 'db.json')
    mtime = os.path.getmtime(path)
    with _db_lock:
        if _db_cache['data'] is None or _db_cache['mtime'] != mtime:
            with open(path, 'r') as file:
                parsed = json.load(file)
            parsed['_by_id'] = {str(item['id']): item for item in parsed.get('apes', [])}
            _db_cache['data'] = parsed
            _db_cache['mtime'] = mtime
        return _db_cache['data']


# In-memory LRU of finished renders, keyed by endpoint + full query. Renders are deterministic
# per query, so identical requests (same picker tiles for every visitor of an ape) are served
# from memory instead of re-composing (~2-4 s each on F1).
RENDER_CACHE_MAX_BYTES = int(os.environ.get('RENDER_CACHE_MAX_BYTES', str(48 * 1024 * 1024)))
_render_cache = OrderedDict()
_render_cache_bytes = 0
_render_lock = threading.Lock()


RENDER_QUERY_KEYS = (
    'tokenId', 'assetType', 'secondAssetType', 'thirdAssetType',
    'mouthAssetType', 'hatAssetType', 'eyesAssetType', 'clubAssetType', 'size',
)


def normalized_render_query_args(args):
    """Cache keys only use allowed params; unknown query keys are ignored."""
    out = {}
    for key in RENDER_QUERY_KEYS:
        if key not in args:
            continue
        raw = args.get(key)
        if raw is None or raw == '':
            continue
        if key == 'tokenId':
            tid = normalize_token_id(raw)
            if not tid or int(tid) > 9999:
                continue
            out[key] = tid
        elif key == 'size':
            try:
                size = int(raw)
            except (TypeError, ValueError):
                continue
            if size in THUMB_SIZES:
                out[key] = str(size)
        else:
            out[key] = str(raw)
    return out


def build_render_cache_key(endpoint, args):
    parts = normalized_render_query_args(args)
    if not parts:
        return endpoint
    return endpoint + '?' + '&'.join(f'{k}={parts[k]}' for k in sorted(parts))


def render_cache_key(endpoint):
    return build_render_cache_key(endpoint, request.args)


def render_cache_get(key):
    with _render_lock:
        hit = _render_cache.get(key)
        if hit is not None:
            _render_cache.move_to_end(key)
        return hit


def render_cache_put(key, data, mimetype):
    global _render_cache_bytes
    if len(data) > RENDER_CACHE_MAX_BYTES // 8:
        return
    with _render_lock:
        old = _render_cache.pop(key, None)
        if old is not None:
            _render_cache_bytes -= len(old[0])
        _render_cache[key] = (data, mimetype)
        _render_cache_bytes += len(data)
        while _render_cache_bytes > RENDER_CACHE_MAX_BYTES and _render_cache:
            _, (d, _m) = _render_cache.popitem(last=False)
            _render_cache_bytes -= len(d)


# Optional small output for picker/list tiles: ?size=160|256|384 -> WebP (a few KB-tens of KB
# instead of a ~400 KB 1000px PNG). Without size the response is unchanged (full PNG).
THUMB_SIZES = (160, 256, 384, 768)


def requested_thumb_size():
    try:
        size = int(request.args.get('size', '0'))
    except ValueError:
        return None
    return size if size in THUMB_SIZES else None


def cached_image_response(data, mimetype, cache_control):
    """Image bytes for CDN caching: no session cookies, stable ETag, long cache headers."""
    response = Response(data, mimetype=mimetype)
    response.headers['Cache-Control'] = cache_control
    response.headers['ETag'] = f'"{hashlib.sha256(data).hexdigest()[:32]}"'
    response.headers['X-Render-Cache'] = 'HIT' if getattr(request, '_render_hit', False) else 'MISS'
    # Deterministic renders must not vary on cookies (Cloud CDN / shared caches).
    vary = response.headers.get('Vary', '')
    if vary:
        kept = ', '.join(v for v in (p.strip() for p in vary.split(',')) if v and v.lower() != 'cookie')
        if kept:
            response.headers['Vary'] = kept
        else:
            response.headers.pop('Vary', None)
    return response


# Minted renders never change for a given query (traits are static) -> long-lived + immutable.
CACHE_IMMUTABLE = 'public, max-age=31536000, s-maxage=31536000, immutable'
# Mint-status-dependent (unminted blur): short.
CACHE_SHORT = 'public, max-age=300, s-maxage=300'

PREVIEW_SIZE = 512
PREVIEW_BASE = 32          # same "medium" level as afa-progress /api/og-ape
PREVIEW_RADIUS = 2.6 * (PREVIEW_SIZE / PREVIEW_BASE) / 2 * 0.6
PREVIEW_NOISE = 22


def blur_preview(image, seed):
    """Medium blur: 32px downsample, upscale, Gaussian blur, grain. Never sharp."""
    from PIL import ImageFilter, ImageChops
    import random
    rgb = image.convert('RGB')
    tiny = rgb.resize((PREVIEW_BASE, PREVIEW_BASE), Image.BOX)
    big = tiny.resize((PREVIEW_SIZE, PREVIEW_SIZE), Image.BICUBIC)
    big = big.filter(ImageFilter.GaussianBlur(PREVIEW_RADIUS))
    rnd = random.Random(int(seed) if str(seed).isdigit() else 1)
    grain_small = Image.frombytes('L', (128, 128), bytes(
        128 - PREVIEW_NOISE // 2 + rnd.randrange(PREVIEW_NOISE) for _ in range(128 * 128)))
    grain = grain_small.resize((PREVIEW_SIZE, PREVIEW_SIZE), Image.NEAREST).convert('RGB')
    return ImageChops.soft_light(big, grain)


RENDER_RATE_LIMIT = 300     # requests (a full picker is ~100 blurred thumbnails)
RENDER_RATE_WINDOW = 60     # seconds, per client IP and instance
_render_rate_hits = {}
_render_rate_lock = threading.Lock()


def render_rate_limited(ip):
    now = time.time()
    with _render_rate_lock:
        hits = [t for t in _render_rate_hits.get(ip, []) if now - t < RENDER_RATE_WINDOW]
        limited = len(hits) >= RENDER_RATE_LIMIT
        if not limited:
            hits.append(now)
        _render_rate_hits[ip] = hits
        if len(_render_rate_hits) > 5000:
            _render_rate_hits.clear()
    return limited


def client_ip():
    return (request.headers.get('X-Forwarded-For') or request.remote_addr or '').split(',')[0].strip()


@app.route('/api/get-asset', methods=['GET'])
def get_asset():
    ip = client_ip()
    if render_rate_limited(ip):
        return json_error({'error': 'rate_limited'}, 429)

    token_id = normalize_token_id(request.args.get('tokenId'))
    if not token_id or int(token_id) > 9999:
        return json_error({'error': 'invalid_id'}, 400)
    force_mint_check = request.args.get('refresh') == '1'
    if not is_minted(token_id, force=force_mint_check):
        return not_minted_response(token_id)

    asset_type = request.args.get('assetType', '')
    second_asset_type = request.args.get('secondAssetType', '')
    third_asset_type = request.args.get('thirdAssetType', '')
    mouth_asset_type = request.args.get('mouthAssetType', '')
    hat_asset_type = request.args.get('hatAssetType', '')
    eyes_asset_type = request.args.get('eyesAssetType', '')
    club_asset_type = request.args.get('clubAssetType', '')

    if club_asset_type == 'elite' and token_id not in elite_ids:
        return json_error({'error': 'Token ID not eligible for elite assets'}, 400)
    if club_asset_type == 'dubai' and token_id not in dubai_ids:
        return json_error({'error': 'Token ID not eligible for dubai assets'}, 400)

    key = render_cache_key('get-asset')
    hit = render_cache_get(key)
    if hit is not None:
        request._render_hit = True
        return cached_image_response(hit[0], hit[1], CACHE_IMMUTABLE)
    try:
        data = load_db()
        size = requested_thumb_size()
        image = compose_ape(token_id, data, asset_type, second_asset_type, third_asset_type,
                          mouth_asset_type, hat_asset_type, eyes_asset_type, club_asset_type,
                          target_size=size)
        if not image:
            return json_error({'error': 'Ape not found'}, 404)

        img_io = BytesIO()
        if size:
            out_img = image if image.size == (size, size) else image.resize((size, size), Image.LANCZOS)
            out_img.save(img_io, 'WEBP', quality=82, method=4)
            mimetype = 'image/webp'
        else:
            image.save(img_io, 'PNG')
            mimetype = 'image/png'
        payload = img_io.getvalue()
        render_cache_put(key, payload, mimetype)
        return cached_image_response(payload, mimetype, CACHE_IMMUTABLE)

    except Exception as e:
        print(f"Error processing Token ID {token_id}: {e}")
        return json_error({'error': 'Internal Server Error'}, 500)


@app.route('/api/get-asset-preview', methods=['GET'])
def get_asset_preview():
    """Blurred try-on preview for UNMINTED tokens. The sharp composite and its
    layers never leave the server; minted tokens must use /api/get-asset."""
    ip = client_ip()
    if render_rate_limited(ip):
        return json_error({'error': 'rate_limited'}, 429)
    token_id = normalize_token_id(request.args.get('tokenId'))
    if not token_id or int(token_id) > 9999:
        return json_error({'error': 'invalid_id'}, 400)
    if is_minted(token_id):
        return json_error({'error': 'Token is minted, use /api/get-asset', 'code': 'MINTED'}, 409)
    club_asset_type = request.args.get('clubAssetType', '')
    if club_asset_type in ('elite', 'dubai'):
        return json_error({'error': 'Club assets are not available in preview'}, 400)
    key = render_cache_key('get-asset-preview')
    hit = render_cache_get(key)
    if hit is not None:
        request._render_hit = True
        return cached_image_response(hit[0], hit[1], CACHE_SHORT)
    try:
        data = load_db()
        image = compose_ape(
            token_id, data,
            request.args.get('assetType', ''), request.args.get('secondAssetType', ''),
            request.args.get('thirdAssetType', ''), request.args.get('mouthAssetType', ''),
            request.args.get('hatAssetType', ''), request.args.get('eyesAssetType', ''), '',
            target_size=256)
        if not image:
            raise ValueError('Ape not found')
        out = BytesIO()
        blurred = blur_preview(image, token_id)
        size = requested_thumb_size()
        if size:
            blurred = blurred.resize((size, size), Image.LANCZOS)
        blurred.save(out, 'WEBP', quality=60)
        payload = out.getvalue()
        render_cache_put(key, payload, 'image/webp')
        return cached_image_response(payload, 'image/webp', CACHE_SHORT)
    except Exception as e:
        print(f"Error building preview for Token ID {token_id}: {e}")
        return json_error({'error': 'Internal Server Error'}, 500)


@app.route('/api/get-background-color', methods=['GET'])
def get_background_color():
    token_id = request.args.get('tokenId')
    if not is_minted(token_id):
        return not_minted_response(token_id)

    try:
        if True:
            data = load_db()
            ape = next((item for item in data["apes"] if str(item["id"]) == token_id), None)
            if ape:
                background_color = next((attr['value'] for attr in ape["metadata"]["attributes"] if attr['trait_type'] == 'Background'), 'Default')
                rgba = color_map.get(background_color, (0, 0, 0, 1))
                print(f"Background color RGB for token ID {token_id}: {rgba}")
                return jsonify({'background_color': rgba})
            else:
                raise ValueError("Ape not found")
    except Exception as e:
        print(f"Error processing Token ID {token_id}: {e}")
        return jsonify({'error': 'Internal Server Error'}), 500


@app.route('/api/get-mouth-trait', methods=['GET'])
def get_mouth_trait():
    """Return the canonical BAYC Mouth attribute for a token (used by Cinema CGI prompt routing)."""
    token_id = request.args.get('tokenId')
    if token_id is None or not str(token_id).strip():
        return jsonify({'error': 'missing tokenId'}), 400
    token_id = str(token_id).strip()
    try:
        data = load_db()
        ape = next((item for item in data["apes"] if str(item["id"]) == token_id), None)
        if not ape:
            return jsonify({'error': 'not_found'}), 404
        mouth = next(
            (attr['value'] for attr in ape["metadata"]["attributes"] if attr['trait_type'] == 'Mouth'),
            None,
        )
        return jsonify({'mouth': mouth})
    except Exception as e:
        print(f"Error resolving mouth trait for Token ID {token_id}: {e}")
        return jsonify({'error': 'Internal Server Error'}), 500


@app.route('/api/elite-token-ids', methods=['GET'])
def get_elite_token_ids():
    try:
        elite_path = os.path.join(os.path.dirname(__file__), 'elite.json')
        with open(elite_path, 'r') as file:
            elite_ids = json.load(file)
        return jsonify([ape['TOKENID'] for ape in elite_ids])
    except Exception as e:
        print(f"Error in get_elite_token_ids: {e}")
        return jsonify({'error': 'Internal Server Error'}), 500

@app.route('/api/dubai-token-ids', methods=['GET'])
def get_dubai_token_ids():
    try:
        dubai_path = os.path.join(os.path.dirname(__file__), 'dubai.json')
        with open(dubai_path, 'r') as file:
            dubai_ids = json.load(file)
        return jsonify([ape['TOKENID'] for ape in dubai_ids])
    except Exception as e:
        print(f"Error in get_dubai_token_ids: {e}")
        return jsonify({'error': 'Internal Server Error'}), 500

@app.route('/', defaults={'path': ''})

@app.route('/<path:path>')
def catch_all(path):
    # Serve static files from the React app's public folder
    if path and os.path.exists(os.path.join(app.static_folder, path)):
        return send_from_directory(app.static_folder, path)
    else:
        # Serve index.html for all other routes to enable SPA routing
        return send_from_directory(app.static_folder, '/index.html')

if __name__ == '__main__':
    app.run(debug=True)