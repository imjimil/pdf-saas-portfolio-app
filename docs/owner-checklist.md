# Owner checklist: decommission the old app

The old version had accounts and a server. None of it is used now. These need doing by hand:

- [x] Shut down the Render service for the old backend.
- [x] Delete the MongoDB Atlas database (it holds old user records), then the cluster.
- [ ] Delete the Google OAuth client used for sign-in.
- [x] Revoke the SMTP credentials used for account emails.
- [ ] Rotate anything in the untracked `atlas-credentials.env`, then delete the file locally.
