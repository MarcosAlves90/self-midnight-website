# Follow-up for the deferred-drop review

The original screenshots and recordings show the unchanged visual behavior. The updated loopback run in corrected-measurement.json exercised the new protocol. The first remote preview was 84–112 ms across the four synthetic cases; there were three movement messages plus a drop and a proof of confirmation, and one canonical write. These are not production latency measurements.

In separate desktop trials an artificial 650 ms hold kept the terminal preview request pending. Sending the offline event before that request settled canceled both a token and an editable-label drop; the observer returned to the canonical location and no canonical write arrived even after the delayed response. Escape, rejection, and tab closure also cleared the preview without a write.

The Firestore emulator verifies that paused maps and pending Interpose cannot publish grid moves, an unrelated revision alone does not prove a drop, confirmed receipts survive a subsequent preview and cancel, and a newer gesture can take over after the canonical anchor is confirmed. The pre-commit fence does not roll back an already initiated canonical request.
