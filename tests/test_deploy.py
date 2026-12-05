import importlib.util
from pathlib import Path
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location('deploy', Path(__file__).parents[1] / 'scripts/deploy.py')
deploy = importlib.util.module_from_spec(spec)
spec.loader.exec_module(deploy)
SHA = 'a' * 40


class DeploymentVerificationTests(unittest.TestCase):
    def test_assets_include_relative_and_root_paths_only(self):
        html = ('<link rel="icon" href="favicon-32.png"><link rel=stylesheet href=styles/site.css><img src="assets/mark.webp">'
                '<script src="/scripts/main.js" defer></script><link href="https://fonts.example/style.css"><link href="//cdn.example/x.css">'
                '<img src="data:image/png;base64,AA=="><a href="#faq">FAQ</a><a href="mailto:a@example.com">Contact</a>')
        self.assertEqual(deploy.local_assets(html), ['/scripts/main.js', 'assets/mark.webp', 'favicon-32.png', 'styles/site.css'])

    def test_relative_assets_are_fetched_from_the_site_root(self):
        html = b'Kompi <link href="styles/site.css"><script src="/scripts/main.js"></script>'
        responses = {'https://example.com/version.json?expected=' + SHA: ('{"commit":"%s"}' % SHA).encode(), 'https://example.com/': html}
        fetched = []
        def fake_request(url, **_):
            fetched.append(url)
            return responses.get(url, b'')
        with patch.object(deploy, 'request', side_effect=fake_request), patch.object(deploy, 'print'):
            deploy.verify_public('https://example.com', SHA)
        self.assertIn('https://example.com/styles/site.css', fetched)
        self.assertIn('https://example.com/scripts/main.js', fetched)

    def test_queue_acceptance_is_not_completion(self):
        states = [
            {'application': {'uuid': 'app'}, 'commit': SHA, 'status': 'queued'},
            {'application': {'uuid': 'app'}, 'commit': SHA, 'status': 'in_progress'},
            {'application': {'uuid': 'app'}, 'commit': SHA, 'status': 'finished'},
        ]
        with patch.object(deploy.time, 'sleep'), patch.object(deploy, 'print'):
            result = deploy.wait_for_deployment(lambda _: states.pop(0), 'deployment', 'app', SHA)
        self.assertEqual(result['status'], 'finished')
        self.assertEqual(states, [])

    def test_wrong_revision_or_application_fails(self):
        for application, commit in [('other', SHA), ('app', 'b' * 40)]:
            with self.subTest(application=application, commit=commit), self.assertRaises(RuntimeError):
                deploy.wait_for_deployment(lambda _: {'application': {'uuid': application}, 'commit': commit, 'status': 'finished'}, 'deployment', 'app', SHA)

    def test_failed_and_cancelled_deployments_fail(self):
        for status in ['failed', 'cancelled-by-user']:
            with self.subTest(status=status), patch.object(deploy, 'print'), self.assertRaises(RuntimeError):
                deploy.wait_for_deployment(lambda _: {'application': {'uuid': 'app'}, 'commit': SHA, 'status': status}, 'deployment', 'app', SHA)

    def test_unfinished_deployment_times_out(self):
        with patch.object(deploy.time, 'monotonic', side_effect=[0, 901]), self.assertRaises(RuntimeError):
            deploy.wait_for_deployment(lambda _: self.fail('Should not poll after timeout'), 'deployment', 1, SHA)

    def test_http_cannot_pass_production_verification(self):
        with self.assertRaises(RuntimeError):
            deploy.verify_public('http://example.com', SHA)

    def test_public_revision_must_match(self):
        with patch.object(deploy.time, 'monotonic', side_effect=[0, 1, 121]), patch.object(deploy.time, 'sleep'), patch.object(deploy, 'request', return_value=b'{"commit":"old"}'), self.assertRaises(RuntimeError):
            deploy.verify_public('https://example.com', SHA)
