const fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path'),
  test = require('node:test'),
  assert = require('node:assert/strict'),
  ts = require('typescript');

require.extensions['.ts'] = (m, f) =>
  m._compile(
    ts.transpileModule(fs.readFileSync(f, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText,
    f,
  );

const {
  prefs,
  phrases,
  pickPhrase,
  QUICK_ACTIONS,
  studyStreak,
  activeFocusRing,
} = require('../src/modules/companion/model.ts');
const { createCompanionPacks, inferPoseKey, normalizeBailongManifest } = require('../electron/companionPacks.cjs');

test('新扩展互动动作、摸头交互与打卡/专注光环计算完整有效', () => {
  assert.ok(QUICK_ACTIONS.length >= 15);
  for (const act of QUICK_ACTIONS) {
    assert.ok(act.id && act.label);
    if (act.reaction) assert.ok(pickPhrase(act.reaction, 0).length > 0);
  }
  assert.ok(
    phrases.pout &&
      phrases.snack &&
      phrases.sleep &&
      phrases.celebrate &&
      phrases.write &&
      phrases.lookup &&
      phrases.curious &&
      phrases.pet,
  );
  assert.ok(pickPhrase('pet', 1).length > 0);
  assert.equal(prefs({ packId: 'custom-dragon' }).packId, 'custom-dragon');
  assert.equal(prefs({ packId: '   ' }).packId, undefined);

  // Streak calculation across consecutive days
  const mkSession = (iso, mins) => ({ startedAt: new Date(iso).getTime(), endedAt: new Date(iso).getTime() + mins * 60000, plannedMinutes: mins, actualMinutes: mins });
  assert.equal(studyStreak([], '2026-12-27'), 0);
  assert.equal(
    studyStreak(
      [
        mkSession('2026-12-25T10:00:00', 25),
        mkSession('2026-12-26T14:00:00', 30),
        mkSession('2026-12-27T09:00:00', 20),
      ],
      '2026-12-27',
    ),
    3,
  );
  // Still counts streak ending yesterday if user hasn't studied yet today
  assert.equal(
    studyStreak([mkSession('2026-12-25T10:00:00', 25), mkSession('2026-12-26T14:00:00', 30)], '2026-12-27'),
    2,
  );

  // Active Pomodoro focus ring progress
  const t0 = 1_700_000_000_000;
  const ring = activeFocusRing([{ startedAt: t0, plannedMinutes: 20, title: '高数练习' }], t0 + 10 * 60000);
  assert.equal(ring.active, true);
  assert.equal(ring.paused, false);
  assert.equal(ring.progress, 0.5);
  assert.equal(ring.remainMin, 10);
  assert.equal(activeFocusRing([], t0).active, false);

  const manifestPath = path.join(__dirname, '..', 'public', 'companion', 'whale-maid', 'manifest.json');
  assert.ok(fs.existsSync(manifestPath), 'builtin whale-maid manifest must exist');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const expectedPoses = [
    'idle', 'curious', 'drift', 'hello', 'study', 'write', 'think', 'lookup', 'idea',
    'happy', 'celebrate', 'cheer', 'shy', 'pout', 'rest', 'snack', 'sleep', 'drag', 'landing', 'peek',
  ];
  for (const pose of expectedPoses) {
    const entry = manifest.poses?.[pose];
    assert.ok(entry && entry.image, `missing pose ${pose}`);
    const imgFile = path.join(path.dirname(manifestPath), entry.image);
    assert.ok(fs.existsSync(imgFile) && fs.statSync(imgFile).size > 2048, `invalid sprite for ${pose}`);
    if (entry.blink) {
      const blinkFile = path.join(path.dirname(manifestPath), entry.blink);
      assert.ok(fs.existsSync(blinkFile) && fs.statSync(blinkFile).size > 2048, `invalid blink for ${pose}`);
    }
  }
});

test('透明 WebM 角色包解析器兼容白龙娘素材清单与自定义目录导入', async () => {
  assert.equal(inferPoseKey('idle_01.webm'), 'idle');
  assert.equal(inferPoseKey('act_happy.webm'), 'happy');
  assert.equal(inferPoseKey('打盹睡觉.webm'), 'sleep');
  assert.equal(inferPoseKey('被拎起来.webm'), 'drag');

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'zs-comp-test-'));
  try {
    const srcPack = path.join(tmp, 'bailong-sample');
    fs.mkdirSync(srcPack, { recursive: true });
    fs.writeFileSync(path.join(srcPack, 'idle_stand.webm'), Buffer.from('FAKEWEBM1'));
    fs.writeFileSync(path.join(srcPack, 'happy_jump.webm'), Buffer.from('FAKEWEBM2'));
    fs.writeFileSync(
      path.join(srcPack, '素材清单.json'),
      JSON.stringify({
        name: '白龙测试包',
        items: [
          { file: 'idle_stand.webm', state: 'idle', renderScale: 1.05, renderOffset: [0, 0.02], loop: true },
          { file: 'happy_jump.webm', state: 'happy', renderScale: 1.0, renderOffset: [0, 0], loop: false },
        ],
      }),
    );

    const norm = normalizeBailongManifest(
      JSON.parse(fs.readFileSync(path.join(srcPack, '素材清单.json'), 'utf8')),
      srcPack,
      'bailong-sample',
    );
    assert.equal(norm.kind, 'video');
    assert.equal(norm.poses.idle.video, 'idle_stand.webm');
    assert.equal(norm.poses.idle.renderScale, 1.05);
    assert.equal(norm.poses.happy.video, 'happy_jump.webm');

    const dataDir = path.join(tmp, 'data');
    const safeJoin = (base, rel) => {
      const full = path.resolve(base, rel);
      const root = path.resolve(base);
      if (full !== root && !full.startsWith(root + path.sep)) throw new Error('escape');
      return full;
    };
    const mgr = createCompanionPacks({
      app: {},
      DATA_DIR: dataDir,
      safeJoin,
      MIME: { '.webm': 'video/webm', '.webp': 'image/webp', '.json': 'application/json' },
    });

    const imported = await mgr.importPackFolder(srcPack);
    assert.equal(imported.ok, true);
    assert.equal(imported.pack.name, '白龙测试包');
    assert.equal(imported.pack.kind, 'video');

    const resolved = mgr.resolveFile(imported.pack.id, 'idle_stand.webm');
    assert.ok(resolved && resolved.mime === 'video/webm');
    assert.equal(mgr.resolveFile(imported.pack.id, '../escape.txt'), null);

    const removed = await mgr.removePack(imported.pack.id);
    assert.equal(removed.ok, true);
    assert.equal((await mgr.removePack('whale-maid')).ok, false);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
