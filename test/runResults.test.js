import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

import { RunsClient } from '../dist/index.js';

const runsTypesSource = ts.createSourceFile(
  'types.ts',
  readFileSync(new URL('../src/runs/types.ts', import.meta.url), 'utf8'),
  ts.ScriptTarget.Latest,
  true,
);

function interfaceMembers(name) {
  for (const statement of runsTypesSource.statements) {
    if (ts.isInterfaceDeclaration(statement) && statement.name.text === name) {
      return new Map(
        statement.members
          .filter(ts.isPropertySignature)
          .map((member) => [
            member.name.getText(runsTypesSource),
            {
              optional: Boolean(member.questionToken),
              type: member.type?.getText(runsTypesSource),
            },
          ]),
      );
    }
  }
  throw new Error(`${name} not found in src/runs/types.ts`);
}

test('GetRunResult and RunResult type execution_start, execution_end and cumulative_duration as optional nullable fields', () => {
  for (const typeName of ['GetRunResult', 'RunResult']) {
    const members = interfaceMembers(typeName);
    assert.deepEqual(members.get('execution_start'), { optional: true, type: 'string | null' });
    assert.deepEqual(members.get('execution_end'), { optional: true, type: 'string | null' });
    assert.deepEqual(members.get('cumulative_duration'), { optional: true, type: 'number | null' });
  }
});

test('getResults returns run timing fields unchanged from the API response', async () => {
  const payload = {
    session_id: 'session-1',
    status: 'execution.success',
    input_variables: {},
    data: { ok: true },
    errors: [],
    workflow_id: 'wf-1',
    session_retries: 0,
    encrypted_variables: [],
    video_urls: [],
    file_urls: null,
    execution_start: '2026-12-06T12:00:00.000Z',
    execution_end: '2026-12-06T12:00:42.500Z',
    cumulative_duration: 42.5,
  };
  const client = new RunsClient({}, async () => payload);

  const result = await client.getResults('session-1');

  assert.equal(result.execution_start, '2026-12-06T12:00:00.000Z');
  assert.equal(result.execution_end, '2026-12-06T12:00:42.500Z');
  assert.equal(result.cumulative_duration, 42.5);
});

test('RunsClient no longer exposes the removed /new_input_variables helpers', () => {
  for (const method of [
    'submitModalAction',
    'submitInputVariables',
    'onPopupDecisionRequired',
    'onInputVariablesRequired',
  ]) {
    assert.equal(method in RunsClient.prototype, false, `${method} must be removed from RunsClient`);
  }
  const source = readFileSync(new URL('../src/runs/RunsClient.ts', import.meta.url), 'utf8');
  assert.equal(source.includes('new_input_variables'), false);
});
