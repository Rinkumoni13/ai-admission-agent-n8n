// Extracts each toolCode jsCode from the generated workflow and executes it
// exactly the way n8n does: `query` in scope, string returned out.
const fs = require('fs');
const wf = JSON.parse(fs.readFileSync('C:/Users/rinku/OneDrive/Desktop/AI-Automation-Portfolio/01-ai-admission-agent.json', 'utf8'));

const tools = {};
for (const n of wf.nodes) {
  if (n.type === '@n8n/n8n-nodes-langchain.toolCode') tools[n.name] = n.parameters.jsCode;
}

function run(name, query) {
  const fn = new Function('query', tools[name]);
  return JSON.parse(fn(query));
}

let pass = 0, fail = 0;
function check(label, cond, detail) {
  if (cond) { pass++; console.log('  PASS  ' + label); }
  else { fail++; console.log('  FAIL  ' + label + (detail ? '  -> ' + JSON.stringify(detail) : '')); }
}

console.log('\n== get_course_catalog ==');
let r = run('get_course_catalog', { course_query: 'ai automation' });
check('finds AI course by name', r.found && r.courses[0].code === 'AIA-101', r);
check('fee formatted in INR', r.courses[0].fee_display === 'INR 24,000', r.courses[0].fee_display);
r = run('get_course_catalog', { course_query: 'python' });
check('finds data course by keyword', r.found && r.courses.some(c => c.code === 'DAT-301'), r.courses && r.courses.map(c=>c.code));
r = run('get_course_catalog', { course_query: 'all' });
check('lists all 5 courses', r.count === 5, r.count);
r = run('get_course_catalog', 'marketing');           // raw string, no schema
check('handles raw string input', r.found && r.courses[0].code === 'DMK-401', r);
r = run('get_course_catalog', { course_query: 'underwater basket weaving' });
check('unknown course -> found:false + fallback list', r.found === false && r.available_courses.length === 5, r);

console.log('\n== check_batch_availability ==');
r = run('check_batch_availability', { course_code: 'AIA-101', preferred_mode: 'any' });
check('two AIA batches', r.found && r.batches.length === 2, r);
check('low seats flagged FILLING FAST', r.batches.find(b => b.batch_id === 'AIA-101-W1').status.includes('FILLING FAST'), r.batches[0].status);
r = run('check_batch_availability', { course_code: 'AIA-101', preferred_mode: 'online' });
check('mode filter works', r.batches.length === 1 && r.batches[0].mode === 'online', r.batches);
r = run('check_batch_availability', { course_code: 'FSD-201', preferred_mode: 'online' });
check('no online FSD -> found:false', r.found === false, r);
r = run('check_batch_availability', { course_code: 'aia-101' });
check('lowercase code normalised', r.found === true, r);

console.log('\n== compute_fee_plan ==');
r = run('compute_fee_plan', { course_code: 'AIA-101', plan: 'full' });
check('full fee correct', r.ok && r.total_display === 'INR 24,000', r);
r = run('compute_fee_plan', { course_code: 'AIA-101', plan: 'emi' });
check('EMI splits into 3', r.installments === 3, r);
check('EMI instalment covers total', r.installments * 8000 >= 24000, r.per_installment_display);
r = run('compute_fee_plan', { course_code: 'FSD-201', plan: 'emi' });
check('45k splits into 4', r.installments === 4, r);
r = run('compute_fee_plan', { course_code: 'AIA-101', plan: 'early_bird' });
check('early bird = 10% off', r.total_display === 'INR 21,600' && r.discount_display === 'INR 2,400', r);
r = run('compute_fee_plan', { course_code: 'NOPE-999', plan: 'full' });
check('bad code rejected', r.ok === false, r);

console.log('\n== book_demo_class ==');
const good = { student_name: 'Rahul Das', phone: '9864012345', course_code: 'AIA-101', slot_iso: '2026-08-27T17:00:00+05:30' };
r = run('book_demo_class', good);
check('valid booking succeeds', r.booked === true, r);
check('booking id shaped DEMO-AIA-#####', /^DEMO-AIA-\d{5}$/.test(r.booking_id), r.booking_id);
check('phone normalised to +91', r.phone === '+919864012345', r.phone);
const r2 = run('book_demo_class', good);
check('booking id is deterministic', r2.booking_id === r.booking_id, [r.booking_id, r2.booking_id]);
r = run('book_demo_class', { ...good, phone: '+91 98640 12345' });
check('accepts spaced / +91 phone', r.booked === true, r);
r = run('book_demo_class', { ...good, phone: '12345' });
check('short phone rejected', r.booked === false && r.errors.some(e => e.includes('phone')), r.errors);
r = run('book_demo_class', { ...good, phone: '1234567890' });
check('non 6-9 start rejected', r.booked === false, r.errors);
r = run('book_demo_class', { ...good, slot_iso: '2030-01-01T10:00:00+05:30' });
check('unlisted slot rejected + slots returned', r.booked === false && r.open_demo_slots.length === 5, r.errors);
r = run('book_demo_class', { ...good, student_name: '' });
check('missing name rejected', r.booked === false && r.errors.some(e => e.includes('student_name')), r.errors);
r = run('book_demo_class', { ...good, course_code: 'XXX-000' });
check('bad course rejected', r.booked === false, r.errors);

console.log('\n== Code nodes ==');
const codeNodes = {};
for (const n of wf.nodes) if (n.type === 'n8n-nodes-base.code') codeNodes[n.name] = n.parameters.jsCode;

// Normalize Input: simulate both trigger shapes
function runNormalize(inputItems) {
  const $input = { all: () => inputItems };
  return new Function('$input', codeNodes['Normalize Input'])($input);
}
let out = runNormalize([{ json: { chatInput: 'I want to learn AI automation', sessionId: 'sess-1' } }]);
check('chat trigger normalised', out[0].json.message === 'I want to learn AI automation' && out[0].json.channel === 'chat-widget', out[0].json);
out = runNormalize([{ json: { body: { message: 'Fees for python course?', phone: '+91 98640 12345' } } }]);
check('webhook + phone -> whatsapp channel', out[0].json.channel === 'whatsapp' && out[0].json.session_id === 'wa-919864012345', out[0].json);
out = runNormalize([{ json: { body: { text: 'hi', email: 'a@b.com' } } }]);
check('email -> website-form channel', out[0].json.channel === 'website-form' && out[0].json.session_id === 'em-a@b.com', out[0].json);
out = runNormalize([{ json: { body: {} } }]);
check('empty payload does not crash', out[0].json.message === 'Hello', out[0].json);

// Merge Reply + Lead
function runMerge(classifierJson, normJson, agentReply) {
  const $ = (name) => ({
    first: () => ({ json: name === 'Admission Agent' ? { output: agentReply } : normJson })
  });
  const $input = { first: () => ({ json: classifierJson }) };
  return new Function('$', '$input', codeNodes['Merge Reply + Lead'])($, $input);
}
const norm = { session_id: 'wa-91', channel: 'whatsapp', message: 'fees?', phone: '+919864012345', received_at: 'X' };
out = runMerge({ output: { intent: 'fee_enquiry', lead_score: 75, urgency: 'medium', demo_booked: false, next_action: 'counsellor_call', summary: 'Asked fees for AIA-101' } }, norm, 'The fee is INR 24,000.');
check('classifier output merged', out[0].json.lead.lead_score === 75 && out[0].json.reply.includes('24,000'), out[0].json);
check('classifier_ok true', out[0].json.lead.classifier_ok === true);
out = runMerge({ output: 'the model returned prose instead of json' }, norm, 'Reply text');
check('classifier failure degrades safely', out[0].json.lead.lead_score === 0 && out[0].json.reply === 'Reply text' && out[0].json.lead.classifier_ok === false, out[0].json.lead);
check('phone falls back to normalized value', out[0].json.lead.phone === '+919864012345', out[0].json.lead.phone);

// Build Counsellor Alert
function runAlert(d) {
  const $input = { first: () => ({ json: d }) };
  return new Function('$input', codeNodes['Build Counsellor Alert'])($input);
}
out = runAlert({
  lead: { lead_score: 92, urgency: 'high', student_name: 'Rahul Das', phone: '+919864012345', course_interest: 'AIA-101', demo_booked: true, booking_id: 'DEMO-AIA-12345', next_action: 'counsellor_call', summary: 'Booked demo, wants job in 3 months' },
  channel: 'whatsapp', student_message: 'I need a job in 3 months, booked the demo'
});
check('alert body has booking id', out[0].json.alert.body.includes('DEMO-AIA-12345'), out[0].json.alert.body);
check('alert subject has score', out[0].json.alert.subject.includes('92/100'), out[0].json.alert.subject);

// Format Response
function runFormat(d) {
  const $input = { first: () => ({ json: d }) };
  return new Function('$input', codeNodes['Format Response'])($input);
}
out = runFormat({ reply: 'Hi!', lead: { lead_score: 10 }, session_id: 's', channel: 'chat-widget', received_at: 'X' });
check('terminal node exposes `output` for chat trigger', out[0].json.output === 'Hi!', out[0].json);
check('escalated flag false without alert', out[0].json.meta.escalated === false, out[0].json.meta);

console.log('\n----------------------------------------');
console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
