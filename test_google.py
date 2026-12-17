"""Offline Google ID-token tests. Run with python -m unittest test_google."""
import json
import os
import time
import unittest
from types import SimpleNamespace
from unittest.mock import patch, MagicMock

from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat
from fastapi import HTTPException, Response
from google.auth import crypt, jwt
from pydantic import ValidationError

import journal


class GoogleTest(unittest.TestCase):
    def test_provider(self):
        request = SimpleNamespace(headers={"x-kinetic": "journal"}, cookies={},
                                  client=SimpleNamespace(host="test"))
        client = "123-test.apps.googleusercontent.com"
        with patch.dict(os.environ, GOOGLE_CLIENT_ID=client):
            self.assertEqual(journal.google_client(), client)
            key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
            pem = key.public_key().public_bytes(Encoding.PEM, PublicFormat.SubjectPublicKeyInfo)
            certificates = SimpleNamespace(status=200, data=json.dumps({"local": pem.decode()}).encode())
            with patch("journal.GoogleRequest") as transport, patch("journal.database") as database:
                transport.return_value.return_value = certificates
                now = int(time.time())
                request.cookies[journal.challenge_cookie] = "browser"
                claims = dict(iss="https://accounts.google.com", sub="123", aud=client,
                              nonce=journal.digest("browser"), iat=now-100, exp=now+300)
                def submit(changes, signing_key=key):
                    token = jwt.encode(crypt.RSASigner(signing_key, "local"), claims | changes)
                    return journal.google_account(journal.GoogleCredential(credential=token.decode()),
                                                  request, Response())

                for change in [dict(iss="invalid"), dict(aud="other"), dict(exp=now-1),
                               dict(nonce="other"), dict(sub="")]:
                    with self.assertRaises(HTTPException) as error:
                        submit(change)
                    self.assertEqual(error.exception.status_code, 401)
                with self.assertRaises(HTTPException):
                    submit({}, rsa.generate_private_key(public_exponent=65537, key_size=2048))
                database.assert_not_called()

                db = MagicMock()
                database.return_value.__enter__.return_value = db
                username = "google:" + journal.digest("123")
                db.execute.return_value.fetchone.return_value = {
                    "id": "test", "username": username, "display_name": "Zoë Lee"}
                db.execute.return_value.fetchall.return_value = []
                result = submit({"name": " Zoë  Lee "})
                self.assertEqual(result["user"]["username"], "Zoë Lee")
                self.assertEqual(result["user"]["id"], "test")
                self.assertNotIn(username, str(result))
                self.assertEqual(db.execute.call_args_list[0].args[1], (username, "Zoë Lee"))
                with self.assertRaises(ValidationError):
                    journal.Credentials(username=username, password="samplepassword")

    def test_display_names(self):
        self.assertEqual(journal.google_display_name({"given_name":"Ali", "family_name":"Khan"}), "Ali Khan")
        self.assertIsNone(journal.google_display_name({"name":"  ", "email":"private@example.com"}))
        db = MagicMock()
        db.execute.return_value.fetchall.return_value = []
        for name, display, expected in [("google:abc", None, "Google account"),
                                        ("google:abc", "Sam Lee", "Sam Lee"),
                                        ("sam", None, "sam")]:
            result = journal.history(db, {"id":"test", "username":name, "display_name":display})
            self.assertEqual(result["user"], {"id":"test", "username":expected})

    def test_disabled(self):
        with patch.dict(os.environ, GOOGLE_CLIENT_ID=""):
            self.assertIsNone(journal.google_client())
