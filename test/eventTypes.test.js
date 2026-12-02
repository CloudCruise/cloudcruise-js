import test from 'node:test';
import assert from 'node:assert/strict';

import { EventType } from '../dist/index.js';

test('EventType values equal the event strings the API sends, including the Decision Required events, execution.waiting_for_login and the deprecated execution.input_required', () => {
  assert.deepEqual(Object.values(EventType).sort(), [
    'agent.decision_answered',
    'agent.decision_requested',
    'agent.error_analysis',
    'execution.failed',
    'execution.input_required',
    'execution.paused',
    'execution.queued',
    'execution.requeued',
    'execution.start',
    'execution.step',
    'execution.stopped',
    'execution.success',
    'execution.waiting_for_login',
    'file.uploaded',
    'interaction.failed',
    'interaction.finished',
    'interaction.waiting',
    'screenshot.uploaded',
    'video.uploaded',
  ]);
});
