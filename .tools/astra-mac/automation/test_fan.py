import os
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch
import fan


class FanTests(unittest.TestCase):
    def test_stops_on_stale_malformed_or_future_signal(self):
        with TemporaryDirectory() as root:
            file = Path(root) / "fan.json"
            self.assertEqual(fan.demand(file, 10), 0)
            for raw in ["{}", "bad", '{"percent":1000}', '{"percent":21}', '{"percent":"55"}']:
                file.write_text(raw)
                os.utime(file, (10, 10))
                self.assertEqual(fan.demand(file, 11), 0)
            file.write_text('{"percent":55}')
            os.utime(file, (10, 10))
            self.assertEqual([fan.demand(file, n) for n in [9, 10, 14, 15]], [0, 55, 55, 0])

    def test_no_remote_cleartext_or_unrelated_entities(self):
        for url in ("http://somewhere.local", "https://id@somewhere", "https://example.org/extra"):
            with self.assertRaises(ValueError):
                fan.controller(url, "fan.trainer")
        with self.assertRaises(ValueError):
            fan.controller("https://example.org", "light.test")

    def test_start_adjust_stop_and_termination(self):
        commands = []
        states = iter([0, 25, 25, 60, 0, 0, 90])
        def read():
            try:
                return next(states)
            except StopIteration:
                raise KeyboardInterrupt
        fan.run(commands.append, read, lambda _: None)
        self.assertEqual(commands, [25, 60, 0, 90, 0])

    @patch("fan.http.client.HTTPSConnection")
    def test_only_fan_commands(self, cls):
        send = fan.controller("https://ha.example", "fan.trainer")
        connection = cls.return_value
        connection.getresponse.return_value.status = 200
        send(75, "test")
        send(0, "test")
        expected = [("/api/services/fan/turn_on", '{"entity_id": "fan.trainer", "percentage": 75}'),
                    ("/api/services/fan/turn_off", '{"entity_id": "fan.trainer"}')]
        self.assertEqual([call.args[1:3] for call in connection.request.call_args_list], expected)


if __name__ == "__main__":
    unittest.main()
