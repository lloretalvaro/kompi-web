"""Deploy a validated Git revision through Coolify's private, signed Git webhook."""

import hashlib
import hmac
from html.parser import HTMLParser
import json
import os
from pathlib import Path
import re
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urljoin, urlsplit
from urllib.request import Request, urlopen

WWW_URL = "https://www.kompilabs.com"


def local_assets(html):
    class Assets(HTMLParser):
        def __init__(self):
            super().__init__()
            self.paths = set()

        def handle_starttag(self, tag, attrs):
            if tag not in ("link", "script", "img", "source"):
                return
            attrs = dict(attrs)
            path = attrs.get("href" if tag == "link" else "src", "")
            # Same-site references only: relative or root-relative, never another host or scheme.
            if path and not urlsplit(path).scheme and not path.startswith(("//", "#")):
                self.paths.add(path)

    assets = Assets()
    assets.feed(html)
    return sorted(assets.paths)


def request(url, *, headers=None, payload=None):
    body = json.dumps(payload, separators=(",", ":")).encode() if payload is not None else None
    headers = dict(headers or {})
    if body is not None:
        headers["Content-Type"] = "application/json"
    # Retry reads only. An ambiguous POST failure must not queue another deployment.
    for attempt in range(5 if body is None else 1):
        try:
            with urlopen(Request(url, data=body, headers=headers), timeout=20) as response:
                return response.read()
        except HTTPError as error:
            if body is not None or error.code not in (408, 429, 500, 502, 503, 504) or attempt == 4:
                raise RuntimeError(f"HTTP {error.code} requesting {url}") from None
        except (URLError, TimeoutError):
            if body is not None or attempt == 4:
                raise RuntimeError(f"Connection failed requesting {url}") from None
        time.sleep(min(2 ** attempt, 10))


def wait_for_deployment(api, deployment_uuid, application_uuid, commit, timeout=900):
    deadline = time.monotonic() + timeout
    previous = None
    while time.monotonic() < deadline:
        deployment = api(f"/deployments/{deployment_uuid}")
        if deployment.get("application", {}).get("uuid") != application_uuid or deployment["commit"] != commit:
            raise RuntimeError("Coolify queued a different application or Git revision")
        status = deployment["status"]
        if status != previous:
            print(f"Coolify deployment {deployment_uuid}: {status}", flush=True)
            previous = status
        if status == "finished":
            return deployment
        if status in ("failed", "cancelled", "canceled", "cancelled-by-user"):
            raise RuntimeError(f"Deployment {deployment_uuid} {status}. Inspect its Coolify logs.")
        time.sleep(5)
    raise RuntimeError(f"Timed out waiting for deployment {deployment_uuid}; inspect Coolify before retrying")


def verify_public(base_url, commit, timeout=120):
    if not base_url.startswith("https://"):
        raise RuntimeError("Production verification requires HTTPS")
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        try:
            version = json.loads(request(f"{base_url}/version.json?expected={commit}"))
            if version.get("commit") == commit:
                homepage = request(base_url + "/").decode()
                if "Kompi" not in homepage:
                    raise RuntimeError("Homepage content check failed")
                # Verify any local assets alongside the HTML and revision metadata.
                for path in local_assets(homepage):
                    request(urljoin(base_url + "/", path))
                print(f"Public HTTPS and assets verified at {base_url}, commit {commit}", flush=True)
                return
        except (RuntimeError, ValueError):
            pass
        time.sleep(5)
    raise RuntimeError("Public site did not serve the intended revision over valid HTTPS")


def main():
    commit = os.environ["GITHUB_SHA"]
    repository = os.environ["GITHUB_REPOSITORY"]
    if os.environ["GITHUB_REF"] != "refs/heads/main" or not re.fullmatch(r"[a-f0-9]{40}", commit):
        raise RuntimeError("Only a full Git commit from main can deploy production")
    # Workflow concurrency serializes deployments. Also reject an older queued run,
    # since GitHub does not guarantee the ordering of pending concurrency jobs.
    github_headers = {"Authorization": "Bearer " + os.environ["GITHUB_TOKEN"], "Accept": "application/vnd.github+json"}
    head = json.loads(request(f"https://api.github.com/repos/{repository}/git/ref/heads/main", headers=github_headers))
    if head["object"]["sha"] != commit:
        raise RuntimeError("A newer main commit exists. Refusing to deploy an older queued workflow.")

    coolify = os.environ["COOLIFY_BASE_URL"].rstrip("/")
    application_uuid = os.environ["COOLIFY_APPLICATION_UUID"]
    api_headers = {"Authorization": "Bearer " + os.environ["COOLIFY_TOKEN"], "Accept": "application/json"}

    def api(path):
        return json.loads(request(coolify + "/api/v1" + path, headers=api_headers))

    request(coolify + "/api/health")
    application = api(f"/applications/{application_uuid}")
    if application["git_branch"] != "main":
        raise RuntimeError("Coolify application has the wrong production branch")
    payload = {
        "ref": "refs/heads/main", "after": commit, "deleted": False,
        "repository": {"full_name": repository},
        "head_commit": {"id": commit, "message": "Deploy validated GitHub Actions revision"},
    }
    encoded = json.dumps(payload, separators=(",", ":")).encode()
    signature = hmac.new(os.environ["COOLIFY_WEBHOOK_SECRET"].encode(), encoded, hashlib.sha256).hexdigest()
    result = json.loads(request(coolify + "/webhooks/source/github/events/manual", payload=payload, headers={
        "X-GitHub-Event": "push",
        "X-GitHub-Delivery": "actions-" + os.environ["GITHUB_RUN_ID"] + "-" + os.environ["GITHUB_RUN_ATTEMPT"],
        "X-Hub-Signature-256": "sha256=" + signature,
    }))
    matching = [item for item in result if item.get("application_uuid") == application_uuid and item.get("deployment_uuid")]
    if len(matching) != 1:
        raise RuntimeError("Coolify did not queue exactly one deployment for the intended application")
    deployment_uuid = matching[0]["deployment_uuid"]
    wait_for_deployment(api, deployment_uuid, application_uuid, commit)
    verify_public(os.environ["PRODUCTION_URL"].rstrip("/"), commit)
    verify_public(WWW_URL, commit)
    summary = f"Deployed `{commit}` to {os.environ['PRODUCTION_URL']}\n\nCoolify deployment: `{deployment_uuid}`\n"
    print(summary)
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with Path(os.environ["GITHUB_STEP_SUMMARY"]).open("a") as output:
            output.write(summary)


if __name__ == "__main__":
    main()
