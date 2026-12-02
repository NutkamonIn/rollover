import assert from 'node:assert/strict';
import test from 'node:test';
import {
  classifySlip,
  extractDateFromReferenceId,
  normalizeSlipDate,
  normalizeSlipTime,
  resolveSlipDate,
} from '../src/lib/slip-classifier.ts';

const MY_ACCOUNTS = [
  {
    account_name: 'นาย สมชาย ใจดี',
    account_number: '1234',
  },
  {
    account_name: 'SOMCHAI JAIDEE',
    account_number: '5678',
  },
];

test('classifies sender=me as expense, receiver=me as income, both=me as transfer', () => {
  const expense = classifySlip(
    {
      senderName: 'นาย สมชาย ใจดี',
      senderAccount: 'xxx-x-x1234-x',
      senderBank: 'KBank',
      receiverName: 'ร้านกาแฟ อเมซอน',
      receiverAccount: 'xxx-x-x9999-x',
      receiverBank: 'SCB',
    },
    MY_ACCOUNTS
  );
  assert.equal(expense.type, 'expense');
  assert.equal(expense.needsReview, false);

  const income = classifySlip(
    {
      senderName: 'บริษัท เอบีซี จำกัด',
      senderAccount: 'xxx-x-x8888-x',
      senderBank: 'BBL',
      receiverName: 'MR. SOMCHAI J.',
      receiverAccount: 'xxx-x-x5678-x',
      receiverBank: 'SCB',
    },
    MY_ACCOUNTS
  );
  assert.equal(income.type, 'income');
  assert.equal(income.needsReview, false);

  const selfTransfer = classifySlip(
    {
      senderName: 'สมชาย ใ.',
      senderAccount: 'xxx-x-x1234-x',
      senderBank: 'KBank',
      receiverName: 'SOMCHAI JAIDEE',
      receiverAccount: 'xxx-x-x5678-x',
      receiverBank: 'SCB',
    },
    MY_ACCOUNTS
  );
  assert.equal(selfTransfer.type, 'transfer');
  assert.equal(selfTransfer.needsReview, false);

  const unknown = classifySlip(
    {
      senderName: 'บุคคลอื่น',
      senderAccount: 'xxx-x-x0000-x',
      senderBank: 'KTB',
      receiverName: 'ร้านค้าทั่วไป',
      receiverAccount: 'xxx-x-x1111-x',
      receiverBank: 'KBank',
    },
    MY_ACCOUNTS
  );
  assert.equal(unknown.needsReview, true);
  assert.equal(unknown.confidence, 'low');
});

test('normalizes Thai Buddhist Era dates (2569 / 69) and times cleanly', () => {
  assert.equal(normalizeSlipDate('2569-12-01', '2026-01-01'), '2026-12-01');
  assert.equal(normalizeSlipDate('69-11-25', '2026-01-01'), '2026-11-25');
  assert.equal(normalizeSlipDate('2026-12-01', '2026-01-01'), '2026-12-01');
  assert.equal(normalizeSlipDate('1 ธ.ค. 69', '2026-01-01'), '2026-12-01');
  assert.equal(normalizeSlipDate('01 ธ.ค. 2569 - 23:00', '2026-01-01'), '2026-12-01');
  assert.equal(normalizeSlipDate('01/12/2569', '2026-01-01'), '2026-12-01');
  assert.equal(normalizeSlipDate('15 พฤศจิกายน 2569', '2026-01-01'), '2026-11-15');
  assert.equal(normalizeSlipDate('invalid', '2026-12-01'), '2026-12-01');

  assert.equal(
    extractDateFromReferenceId('C20261201633523030296'),
    '2026-12-01'
  );
  assert.equal(extractDateFromReferenceId('69V45UD7WI8YR3FME8S'), null);

  assert.equal(
    resolveSlipDate({
      referenceId: 'C20261201633523030296',
      rawDateText: '01 ธ.ค. 2569 - 23:00',
      isoDate: '2026-01-01',
      fallbackDate: '2026-12-02',
    }),
    '2026-12-01'
  );
  assert.equal(
    resolveSlipDate({
      referenceId: '',
      rawDateText: '01 ธ.ค. 2569 - 23:00',
      isoDate: '2026-01-01',
      fallbackDate: '2026-12-02',
    }),
    '2026-12-01'
  );

  const krungthaiMasked = classifySlip(
    {
      senderName: 'นายณัฐกมล อ * * *',
      senderAccount: 'XXX-X-XX917-9',
      senderBank: 'Krungthai',
      receiverName: 'TrustLoan',
      receiverAccount: '010555609115221',
      receiverBank: '',
    },
    [{ account_name: 'ณัฐกมล อินสอน', account_number: '0644456313' }]
  );
  assert.equal(krungthaiMasked.type, 'expense');
  assert.equal(krungthaiMasked.needsReview, false);

  assert.equal(normalizeSlipTime('9:05 น.'), '09:05');
  assert.equal(normalizeSlipTime('23:45'), '23:45');
  assert.equal(normalizeSlipTime('bad'), '');
});
