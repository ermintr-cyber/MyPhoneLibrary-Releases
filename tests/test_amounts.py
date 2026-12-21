import tempfile
import unittest
import json
from server import Store


class AmountsTest(unittest.TestCase):
    def test_blank_and_zero_survive_edit_and_backup(self):
        with tempfile.TemporaryDirectory() as folder:
            store = Store(folder)
            row = store.save_record(dict(brand="Nokia", model="Test", instances=[
                dict(price=0, value=0, currency="EUR", price_recorded=True),
                dict(price=40, currency="KM", value_recorded=True, value="")
            ]))
            self.assertEqual([(u['price_recorded'], u['value_recorded']) for u in row['instances']],
                             [(True, False), (True, False)])
            row['instances'][0]['value_recorded'] = True
            row = store.save_record(row, row['rev'])
            before = store.records()[0]["instances"]
            archive = store.backup()
            store.restore((store.backups / archive['name']).read_bytes())
            self.assertEqual(store.records()[0]['instances'], before)

    def test_unmodified_legacy_units_keep_review_state(self):
        with tempfile.TemporaryDirectory() as folder:
            store = Store(folder)
            row = store.save_record(dict(brand="Nokia", model="Test", instances=[
                dict(price=30, value=0, verification_action="complete")
            ]))
            unit = row['instances'][0]
            del unit['price_recorded'], unit['value_recorded']
            with store.connect() as conn:
                data=json.loads(conn.execute("SELECT data FROM records WHERE id=?",(row['id'],)).fetchone()[0])
                data['instances'] = [unit]
                conn.execute("UPDATE records SET data=? WHERE id=?", (json.dumps(data), row['id']))
            row = store.save_record(store.records()[0], row['rev'])
            self.assertTrue(row['instances'][0]['checked_complete'])
            row['instances'][0]['value_recorded'] = True
            revised = store.save_record(row, row['rev'])
            self.assertFalse(revised['instances'][0]['checked_complete'])
