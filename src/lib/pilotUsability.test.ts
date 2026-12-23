import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildStudyCsv, summarizeStudy, STUDY_TASKS, type StudyResult } from './pilotUsability';
test('usability metrics distinguish observed attempts, assistance and no data',()=>{
  const rows: StudyResult[] = [
    {taskId:'owner_calendar',outcome:'independent',elapsedSeconds:4,clicks:1,errors:0},
    {taskId:'owner_calendar',outcome:'assisted',elapsedSeconds:10,clicks:2,errors:1},
    {taskId:'owner_calendar',outcome:'not_completed',elapsedSeconds:20,clicks:3,errors:2},
  ];
  const report=summarizeStudy(rows);
  assert.equal(report[0].independentPercent,33);
  assert.equal(report[0].medianSeconds,10);
  assert.equal(report[0].completed,2);
  assert.equal(report[0].errorCount,3);
  assert.equal(report[1].independentPercent,null);
  assert.equal(report[1].medianSeconds,null);
  assert.equal(buildStudyCsv(rows).split('\r\n').length,4);
  assert.match(buildStudyCsv(rows),/1,owner,owner_calendar,independent,4,1,0/);
});


test('pilot readiness measures the existing next-care and consultation journeys without identifiers',()=>{
 const task=STUDY_TASKS.find(t=>t.id==='owner_next_care');
 assert.equal(task?.role,'owner');
 assert.equal(task?.targetClicks,1);
 const consultation=STUDY_TASKS.find(t=>t.id==='vet_consultation');
 assert.equal(consultation?.role,'vet');
 assert.match(consultation?.instruction||'',/demo aislada/);
 const result:StudyResult={taskId:'owner_next_care',outcome:'independent',elapsedSeconds:12,clicks:1,errors:0};
 assert.match(buildStudyCsv([result]),/1,owner,owner_next_care,independent,12,1,0/);
 assert.equal(summarizeStudy([result]).find(t=>t.id==='owner_next_care')?.independent,1);
});
