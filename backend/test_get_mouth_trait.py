import json
import os
import sys

import pytest

sys.path.insert(0, os.path.dirname(__file__))

import app as afa_app  # noqa: E402


@pytest.fixture
def client():
    afa_app.app.config['TESTING'] = True
    with afa_app.app.test_client() as c:
        yield c


def test_get_mouth_trait_known_unshaven(client):
    data = afa_app.load_db()
    unshaven = next(
        (
            item for item in data["apes"]
            if any(
                attr.get("trait_type") == "Mouth"
                and "Unshaven" in str(attr.get("value", ""))
                for attr in item["metadata"]["attributes"]
            )
        ),
        None,
    )
    assert unshaven is not None, "fixture db should include an Unshaven mouth ape"
    token_id = str(unshaven["id"])
    res = client.get(f'/api/get-mouth-trait?tokenId={token_id}')
    assert res.status_code == 200
    body = json.loads(res.data)
    assert 'Unshaven' in body.get('mouth', '')


def test_get_mouth_trait_missing_token(client):
    res = client.get('/api/get-mouth-trait')
    assert res.status_code == 400


def test_get_mouth_trait_not_found(client):
    res = client.get('/api/get-mouth-trait?tokenId=99999999')
    assert res.status_code == 404