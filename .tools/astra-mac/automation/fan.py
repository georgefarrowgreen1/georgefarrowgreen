"""Opt-in Mac adapter for one Home Assistant fan with percentage control."""

import argparse
import getpass
import http.client
import json
import os
from pathlib import Path
import re
import stat
import time
from urllib.parse import urlsplit


DEMAND = Path.home() / "Library/Application Support/Astra/Accessories/fan.json"


def demand(path, now):
    """Treat a lost, stale or unexpected signal as a request to stop."""
    try:
        info = path.lstat()
        if (not stat.S_ISREG(info.st_mode) or info.st_uid != os.getuid()
                or info.st_size > 32 or not 0 <= now - info.st_mtime < 5):
            return 0
        value = json.loads(path.read_bytes())["percent"]
        if type(value) is int and 20 <= value <= 100 and value % 5 == 0:
            return value
    except (OSError, ValueError, TypeError, KeyError):
        pass
    return 0


def controller(url, entity):
    endpoint = urlsplit(url)
    if (not endpoint.hostname or endpoint.username is not None or endpoint.password is not None
            or endpoint.query or endpoint.fragment or endpoint.path not in ("", "/")
            or not re.fullmatch(r"fan\.[a-z0-9_]+", entity)):
        raise ValueError("Supply a Home Assistant origin and a single fan entity.")
    if endpoint.scheme == "https":
        connect = http.client.HTTPSConnection
    elif endpoint.scheme == "http" and endpoint.hostname in ("127.0.0.1", "::1"):
        connect = http.client.HTTPConnection
    else:
        raise ValueError("Use HTTPS or an HTTP loopback address.")
    port = endpoint.port

    def set_speed(percent, token):
        # No redirects and no command line or log containing the access token.
        connection = connect(endpoint.hostname, port, timeout=3)
        command = "turn_on" if percent else "turn_off"
        data = {"entity_id": entity}
        if percent:
            data["percentage"] = percent
        try:
            connection.request("POST", "/api/services/fan/" + command, json.dumps(data),
                               {"Authorization": "Bearer " + token, "Content-Type": "application/json"})
            if connection.getresponse().status != 200:
                raise OSError("Home Assistant declined the fan change.")
        finally:
            connection.close()

    return set_speed


def run(set_speed, read, sleep):
    # Never send a stop to a fan we haven't tried to run. If an HTTP reply
    # is lost, keep trying to stop on expiry even without acknowledgement.
    owned = False
    applied = 0
    try:
        while True:
            percent = read()
            if percent != applied:
                owned = owned or bool(percent)
                try:
                    set_speed(percent)
                    applied, owned = percent, bool(percent)
                except (OSError, http.client.HTTPException):
                    if applied is not None:
                        print("Fan unavailable. Check the fan manually. Retrying.")
                    applied = None
            sleep(1)
    except KeyboardInterrupt:
        pass
    finally:
        if owned:
            try:
                set_speed(0)
            except (OSError, http.client.HTTPException):
                print("Could not switch off. Stop the fan manually.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("origin", help="Home Assistant HTTPS origin")
    parser.add_argument("entity", help="Dedicated fan, e.g. fan.trainer")
    args = parser.parse_args()
    try:
        send = controller(args.origin, args.entity)
    except ValueError as error:
        parser.error(str(error))
    token = getpass.getpass("Home Assistant access token: ").strip()
    if not token or not token.isascii() or not token.isprintable():
        parser.error("Invalid access token.")
    print("Watching Astra. Press Ctrl+C to stop.")
    run(lambda percent: send(percent, token), lambda: demand(DEMAND, time.time()), time.sleep)


if __name__ == "__main__":
    main()
