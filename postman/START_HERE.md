# Balay Postman collection

Import [Balay.postman_collection.json](Balay.postman_collection.json). Point `base_url` at an isolated local app such as `http://localhost:3000`. The setup requests generate fictional account credentials and save tokens in collection variables during the run. Keep populated exports private.

1. Run folders **01** through **06** in order. In folder **03**, choose the bundled `demo-photo.png` for the binary upload if the runner cannot resolve it. The original listing cover travels with the create request.
2. **Optional A** exercises external geocoding and routing. Configure campus coordinates and run it before archiving the listing.
3. **Optional B** requires the newly created `rent_id` from folder 05. Verify the database contains only fictional records, add that ID to `BALAY_TEST_RENT_IDS`, set both simulation flags and restart the same app. Run this folder before cleanup.
4. Run **07** last to archive the listing and log out. The isolated accounts and history remain available for inspection in PostgreSQL.

The other collections are historical or specific to standalone payment demonstrations. See [the release review](../docs/RELEASE-REVIEW.md) for recorded results.
