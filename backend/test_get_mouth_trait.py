"""GET /api/get-mouth-trait — BAYC Mouth lookup for Cinema CGI prompt routing."""
import json
import unittest

from app import app, load_db


class GetMouthTraitRouteTest(unittest.TestCase):
    def setUp(self):
        self.app = app
        self.app.config['TESTING'] = True
        self.client = self.app.test_client()

    def test_known_unshaven_mouth(self):
        data = load_db()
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
        self.assertIsNotNone(unshaven, "fixture db should include an Unshaven mouth ape")
        token_id = str(unshaven["id"])
        res = self.client.get(f'/api/get-mouth-trait?tokenId={token_id}')
        self.assertEqual(res.status_code, 200)
        body = json.loads(res.data)
        self.assertIn('Unshaven', body.get('mouth', ''))

    def test_missing_token(self):
        res = self.client.get('/api/get-mouth-trait')
        self.assertEqual(res.status_code, 400)

    def test_not_found(self):
        res = self.client.get('/api/get-mouth-trait?tokenId=99999999')
        self.assertEqual(res.status_code, 404)


if __name__ == '__main__':
    unittest.main()