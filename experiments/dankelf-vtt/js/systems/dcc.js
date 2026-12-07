// System Registry + Dungeon Crawl Classics (DCC RPG) System Module
window.DarkElf = window.DarkElf || { state: {}, dom: {}, fn: {} };
window.DarkElf.systems = window.DarkElf.systems || {};

(function initSystemRegistry() {
  const registry = window.DarkElf.systems;
  let activeSystemId = localStorage.getItem('dankelf_active_system') || 'dcc';
  let systemHost = null;

  function closeSystemPopover() {
    const pop = document.getElementById('system-popover');
    if (pop && typeof pop.hidePopover === 'function') {
      try { pop.hidePopover(); } catch (_) {}
    }
  }

  function registerSystem(def) {
    if (!def || !def.id) return;
    registry[def.id] = def;
    if (!registry[activeSystemId]) activeSystemId = def.id;
    renderSystemPopover();
  }

  function getActiveSystem() {
    return registry[activeSystemId] || registry.dcc || Object.values(registry)[0] || null;
  }

  function setActiveSystem(id) {
    if (!registry[id]) return;
    activeSystemId = id;
    try { localStorage.setItem('dankelf_active_system', id); } catch (_) {}
    renderSystemPopover();
  }

  function renderSystemPopover() {
    const pop = document.getElementById('system-popover');
    const titleEl = document.getElementById('system-popover-title');
    const bodyEl = document.getElementById('system-popover-body');
    const triggerBtn = document.getElementById('btn-open-system');
    const sys = getActiveSystem();
    if (!pop || !bodyEl || !sys) return;

    if (titleEl) {
      titleEl.textContent = sys.menuTitle || `${sys.shortLabel || sys.name} Tools`;
    }
    if (triggerBtn) {
      triggerBtn.title = `System Tools (${sys.name || sys.shortLabel || sys.id})`;
      triggerBtn.dataset.systemId = sys.id;
      const badge = triggerBtn.querySelector('.system-btn-badge');
      if (badge) badge.textContent = sys.shortLabel || sys.id.toUpperCase();
    }

    bodyEl.innerHTML = '';

    // Optional system switcher when multiple systems are registered
    const allSystems = Object.values(registry);
    if (allSystems.length > 1) {
      const swWrap = document.createElement('div');
      swWrap.className = 'system-switcher-row';
      const swSel = document.createElement('select');
      swSel.className = 'entity-popup-select';
      swSel.setAttribute('aria-label', 'Active game system');
      allSystems.forEach(s => {
        const opt = document.createElement('option');
        opt.value = s.id;
        opt.textContent = s.name || s.id;
        if (s.id === sys.id) opt.selected = true;
        swSel.appendChild(opt);
      });
      swSel.addEventListener('change', (e) => {
        e.stopPropagation();
        setActiveSystem(swSel.value);
      });
      swWrap.appendChild(swSel);
      bodyEl.appendChild(swWrap);
    }

    const items = typeof sys.getItems === 'function' ? sys.getItems(systemHost) : (sys.items || []);
    items.forEach(item => {
      if (!item) return;
      if (item.kind === 'custom' && typeof item.render === 'function') {
        const node = item.render(systemHost, closeSystemPopover);
        if (node) {
          if (item.gmOnly) node.classList.add('gm-only-control');
          bodyEl.appendChild(node);
        }
        return;
      }
      if (item.kind === 'divider') {
        const div = document.createElement('div');
        div.className = `system-menu-divider${item.gmOnly ? ' gm-only-control' : ''}`;
        if (item.label) div.textContent = item.label;
        bodyEl.appendChild(div);
        return;
      }
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `footer-action-btn${item.gmOnly ? ' gm-only-control' : ''}`;
      if (item.id) btn.id = item.id;
      btn.textContent = item.label || 'Action';
      if (item.title) btn.title = item.title;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (typeof item.action === 'function') {
          item.action(systemHost, closeSystemPopover);
        }
        if (item.keepOpen !== true) closeSystemPopover();
      });
      bodyEl.appendChild(btn);
    });
  }

  // --- Shared Dice Helpers ---
  function dccAbilityMod(score) {
    const n = parseInt(score, 10);
    if (!Number.isFinite(n)) return 0;
    if (n <= 3) return -3;
    if (n <= 5) return -2;
    if (n <= 8) return -1;
    if (n <= 12) return 0;
    if (n <= 15) return 1;
    if (n <= 17) return 2;
    return 3;
  }

  function fmtSigned(n) {
    const v = parseInt(n, 10) || 0;
    return v > 0 ? `+${v}` : String(v);
  }

  function rollDie(sides) {
    return 1 + Math.floor(Math.random() * sides);
  }

  function rollDice(count, sides) {
    let sum = 0;
    for (let i = 0; i < count; i++) sum += rollDie(sides);
    return sum;
  }

  function pickRandom(arr) {
    if (!Array.isArray(arr) || !arr.length) return null;
    return arr[Math.floor(Math.random() * arr.length)];
  }

  // --- DCC RPG 0-Level Funnel Generator ---
  function resolveDccWeaponInfo(rawWeapon, weaponsTable) {
    const label = String(rawWeapon || 'Club').trim();
    const low = label.toLowerCase();
    let key = low;
    const asMatch = low.match(/\(as\s+([^)]+)\)/);
    if (asMatch) key = asMatch[1].trim();
    if (key === 'axe') key = 'handaxe';
    if (key === 'bow') key = 'shortbow';
    if (key === 'pitchfork') key = 'spear';
    if (key === 'trowel' || key === 'chisel' || key === 'knife' || key === 'awl') key = 'dagger';
    if (key === 'hammer' || key === 'shovel' || key === 'crowbar' || key === 'stick' || key === 'cudgel') key = 'club';

    let hit = weaponsTable && weaponsTable[key];
    if (!hit && weaponsTable) {
      const foundKey = Object.keys(weaponsTable).find(k => key.includes(k) || low.includes(k));
      if (foundKey) hit = weaponsTable[foundKey];
    }
    const isRanged = /sling|bow|dart|blowgun|crossbow|javelin/i.test(low);
    return {
      label,
      damage: (hit && hit.damage) ? hit.damage : '1d4',
      range: (hit && hit.range) ? hit.range : '',
      isRanged
    };
  }

  function buildZeroLevelPrefilledValues() {
    const data = window.DCC_ZERO_LEVEL_DATA || { augurs: [], occupations: [], equipment: [], weapons: {} };
    const str = rollDice(3, 6);
    const agl = rollDice(3, 6);
    const sta = rollDice(3, 6);
    const per = rollDice(3, 6);
    const intScore = rollDice(3, 6);
    const lck = rollDice(3, 6);

    const strMod = dccAbilityMod(str);
    const aglMod = dccAbilityMod(agl);
    const staMod = dccAbilityMod(sta);
    const perMod = dccAbilityMod(per);
    const lckMod = dccAbilityMod(lck);

    const occRoll = rollDie(100);
    const occ = (data.occupations || []).find(o => occRoll >= o.min && occRoll <= o.max)
      || { name: 'Turnip farmer', weapon: 'Pitchfork (as spear)', tradeGood: 'Turnip' };

    const augurList = data.augurs || [];
    const augur = augurList.length ? augurList[rollDie(augurList.length) - 1] : { text: 'Born on the battlefield: Damage rolls' };
    const equipList = data.equipment || [];
    const equip = equipList.length ? equipList[rollDie(equipList.length) - 1] : { item: 'Torch', cost: '1 cp' };

    const occLow = occ.name.toLowerCase();
    let speed = "30'";
    let languages = 'Common';
    let traits = '';
    if (occLow.startsWith('dwarven')) {
      speed = "20'";
      languages = 'Common, Dwarf';
      traits = "Infravision 60', underground sense, slow (20')";
    } else if (occLow.startsWith('elven')) {
      speed = "30'";
      languages = 'Common, Elf';
      traits = "Infravision 60', heightened senses, iron vulnerability";
    } else if (occLow.startsWith('halfling')) {
      speed = "20'";
      languages = 'Common, Halfling';
      traits = "Infravision 60', stealthy, two-weapon fighting";
    }

    const hp = Math.max(1, rollDie(4) + staMod);
    const ac = 10 + aglMod;
    const cp = rollDice(5, 12);
    const wep = resolveDccWeaponInfo(occ.weapon, data.weapons);
    const atkMod = wep.isRanged ? aglMod : strMod;
    const dmgMod = wep.isRanged ? 0 : strMod;
    const dmgStr = dmgMod === 0 ? wep.damage : `${wep.damage}${fmtSigned(dmgMod)}`;
    const weaponLine = `${wep.label} ${fmtSigned(atkMod)} ${wep.isRanged ? 'ranged' : 'melee'} (${dmgStr}${wep.range ? `, rng ${wep.range}` : ''})`;

    const gearLines = [];
    if (occ.tradeGood) gearLines.push(`Trade good: ${occ.tradeGood}`);
    if (equip && equip.item) gearLines.push(equip.item);

    return {
      'fld-occupation': occ.name,
      'fld-class': '0-Level',
      'fld-alignment': 'N',
      'fld-speed': speed,
      'fld-level': '0',
      'fld-xp': '0',
      'fld-ac': String(ac),
      'fld-ac-natural': String(ac),
      'fld-hp': String(hp),
      'fld-hp-max': String(hp),
      'fld-init': fmtSigned(aglMod),
      'fld-action-dice': '1d20',
      'fld-attack': '+0',
      'fld-crit-die': '1d4',
      'fld-crit-table': 'I',
      'fld-melee-atk': fmtSigned(strMod),
      'fld-melee-dmg': fmtSigned(strMod),
      'fld-missile-atk': fmtSigned(aglMod),
      'fld-missile-dmg': '0',
      'fld-str': String(str),
      'fld-str-max': String(str),
      'fld-agl': String(agl),
      'fld-agl-max': String(agl),
      'fld-sta': String(sta),
      'fld-sta-max': String(sta),
      'fld-per': String(per),
      'fld-per-max': String(per),
      'fld-int': String(intScore),
      'fld-int-max': String(intScore),
      'fld-lck': String(lck),
      'fld-lck-max': String(lck),
      'fld-ref': fmtSigned(aglMod),
      'fld-fort': fmtSigned(staMod),
      'fld-will': fmtSigned(perMod),
      'fld-lucky-roll': `${augur.text} (${fmtSigned(lckMod)})`,
      'fld-languages': languages,
      'fld-weapon': weaponLine,
      'fld-gear': gearLines.join('\n'),
      'fld-treasure': `${cp} cp`,
      'fld-armor': 'None (AC 10 + AGL)',
      'fld-notes': traits
    };
  }

  function spawnZeroLevelCharacter(host, prefilled = false, posOverride = null) {
    const createChar = (host && typeof host.createNewCharacter === 'function')
      ? host.createNewCharacter
      : window.createNewCharacter;
    if (typeof createChar !== 'function') return null;
    const opts = {
      sheetVariant: 'dcc-0',
      values: prefilled ? buildZeroLevelPrefilledValues() : {
        'fld-level': '0',
        'fld-class': '0-Level',
        'fld-speed': "30'",
        'fld-action-dice': '1d20',
        'fld-crit-die': '1d4',
        'fld-crit-table': 'I',
        'fld-languages': 'Common'
      }
    };
    if (posOverride && Number.isFinite(posOverride.left) && Number.isFinite(posOverride.top)) {
      opts.left = posOverride.left;
      opts.top = posOverride.top;
    }
    return createChar(true, null, opts);
  }

  function spawnFourZeroLevelCharacters(host) {
    const baseSpawn = window.getViewportBottomSpawnRect
      ? window.getViewportBottomSpawnRect(520, 540, 0)
      : { left: 1120, top: 1920 };
    const offsets = [
      { dx: -160, dy: -60 },
      { dx: 160, dy: -60 },
      { dx: -120, dy: 80 },
      { dx: 200, dy: 80 }
    ];
    const created = [];
    offsets.forEach(({ dx, dy }) => {
      const left = Math.max(40, Math.min(2420, Math.round(baseSpawn.left + dx)));
      const top = Math.max(40, Math.min(2400, Math.round(baseSpawn.top + dy)));
      const ch = spawnZeroLevelCharacter(host, true, { left, top });
      if (ch) created.push(ch);
    });
    return created;
  }

  // --- Beast-o-Matic (Hexanomicon Ch. 4) Chaos Wildlife Generator (Judge-Only) ---
  const DICE_CHAIN = ['d3', 'd4', 'd5', 'd6', 'd7', 'd8', 'd10', 'd12', 'd14', 'd16', 'd20', 'd24', 'd30'];

  const BEAST_ICON_MAP = {
    'Ant': 'ant',
    'Ape': 'gorilla',
    'Bats, Giant': 'evil-bat',
    'Bear': 'bear-head',
    'Beetles': 'beetle-shell',
    'Birds, Large': 'raven',
    'Cats': 'cat',
    'Crabs': 'crab',
    'Centipedes, Large': 'centipede',
    'Dogs': 'hound',
    'Elves': 'elf-ear',
    'Flowers, Giant': 'carnivorous-plant',
    'Ghost': 'ghost',
    'Gnomes': 'dwarf-face',
    'Goblins': 'goblin-head',
    'Lizards': 'lizardman',
    'Men': 'bandit',
    'Monkeys': 'monkey',
    'Plants': 'carnivorous-plant',
    'Pigs': 'boar-tusks',
    'Rats, Ususual Size': 'rat',
    'Serpents, Constrictor': 'snake',
    'Slugs': 'snail',
    'Spiders, large': 'spider-alt',
    'Trees': 'evil-tree',
    'Wolves': 'wolf-head',
    'Women': 'medusa-head',
    'Worms': 'giant-squid',
    'Mushrooms': 'mushroom-gills',
    'Vines': 'vine-whip'
  };

  function bumpDie(dieStr, steps) {
    if (!steps || steps <= 0) return dieStr;
    const m = String(dieStr || '').match(/(\d+)?(d\d+)/);
    if (!m) return dieStr;
    const count = m[1] || '';
    const idx = DICE_CHAIN.indexOf(m[2]);
    if (idx === -1) return dieStr;
    return count + DICE_CHAIN[Math.min(DICE_CHAIN.length - 1, idx + steps)];
  }

  function getBeastLevelScaling(level) {
    if (level <= 2) return { statBonus: 0, hdDice: 0 };
    if (level <= 4) return { statBonus: level - 2, hdDice: 1 };
    const extra = level - 4;
    return { statBonus: 2 + extra * 2, hdDice: 1 + extra };
  }

  function scaleBeastHD(hdStr, extraDice) {
    if (!extraDice || extraDice <= 0) return hdStr;
    const m = String(hdStr || '1d8').match(/^(\d+)d(\d+)(.*)$/);
    if (m) return `${parseInt(m[1], 10) + extraDice}d${m[2]}${m[3] || ''}`;
    return `${hdStr} +${extraDice} HD`;
  }

  function scaleBeastQuantity(qtyStr, level) {
    if (!qtyStr || level <= 4) return qtyStr || '1';
    const steps = level - 4;
    const m = String(qtyStr).match(/^(\d+)d(\d+)(.*)$/);
    if (m) return `${m[1]}${bumpDie(`d${m[2]}`, steps)}${m[3] || ''}`;
    return qtyStr;
  }

  function bumpBeastAttack(atkStr, bonus, steps) {
    if (!atkStr) return '';
    let out = String(atkStr).replace(/\*see above\*/gi, '').trim();
    out = out.replace(/([+-]?\d+)\s*(melee|ranged)/gi, (_m, numStr, kind) => {
      const boosted = parseInt(numStr, 10) + bonus;
      return `${boosted >= 0 ? `+${boosted}` : boosted} ${kind}`;
    });
    if (steps > 0) {
      out = out.replace(/\((\d+)?d(\d+)([^)]*)\)/g, (_m, cnt, sides, rest) => `(${bumpDie(`${cnt || '1'}d${sides}`, steps)}${rest})`);
    }
    return out;
  }

  function scaleBeastDescStats(text, statBonus) {
    if (!text) return '';
    let str = String(text).replace(/^[,\s;]+/, '');
    if (statBonus <= 0) return str;
    str = str.replace(/\bDC\s+(\d+)\b/gi, (_m, n) => `DC ${parseInt(n, 10) + statBonus}`);
    str = str.replace(/\bSC\s+(\d+)\b/gi, (_m, n) => `SC ${parseInt(n, 10) + statBonus}`);
    str = str.replace(/([+-]\d+)\s*(Bite|Claw|Slam|Attack|melee|ranged)\b/gi, (_m, n, w) => {
      const boosted = parseInt(n, 10) + statBonus;
      return `${boosted >= 0 ? `+${boosted}` : boosted} ${w}`;
    });
    str = str.replace(/\((\d+)?d(\d+)([^)]*)\)/gi, (_m, cnt, sides, rest) => `(${bumpDie(`${cnt || '1'}d${sides}`, statBonus)}${rest})`);
    str = str.replace(/(?<!\()\b(\d+)?d(\d+)(\s*(?:cold|fire|acid|dissolve|electrical)?\s*(?:damage|dmg|dam|hp\/round|\/turn|each\s+round|per\s+round))\b/gi,
      (_m, cnt, sides, rest) => bumpDie(`${cnt || '1'}d${sides}`, statBonus) + rest);
    return str;
  }

  function cleanBeastMarkdownText(text) {
    if (!text) return '';
    let s = String(text);
    if (s.includes('|')) s = s.replace(/\|[\s\S]*$/, '').trim();
    s = s.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
    s = s.replace(/\*\*([^*]+)\*\*/g, '$1');
    s = s.replace(/\*([^*]+)\*/g, '$1');
    s = s.replace(/(?:[;,]\s*)?[+-]\d+\s*(?:AC|Fort(?:itude)?|Ref(?:lex)?|Will|Init(?:iative)?|HD|DMG|Damage)\b/gi, '');
    s = s.replace(/[;,]\s*([.?!])/g, '$1');
    s = s.replace(/\s{2,}/g, ' ').trim();
    if (s && !/[.?!]$/.test(s)) s += '.';
    return s;
  }

  function rollBeastPowerSubtable(power) {
    if (!power) return null;
    switch (power.name) {
      case 'Extra Bits':
        return pickRandom([
          'Mutated with an extra head (+1d20 bite attack, -50% chance to be surprised).',
          'Mutated with extra arms (+1d20 Action Die).',
          "Mutated with extra legs (+20' Move).",
          'Mutated with a barbed tail (+1d20 tail attack, 1d5 damage).',
          'Mutated with quills and spikes (+1d3 damage to attacks and grapples).',
          'Mutated with thick chitinous scales and a protective shell.'
        ]);
      case 'Magic':
        return pickRandom([
          'Innate spell ability: Chill touch (SC 17).',
          'Innate spell ability: Choking cloud (SC 13).',
          'Innate spell ability: Color spray (SC 13).',
          'Innate spell ability: Flaming hands (SC 17).',
          'Innate spell ability: Magic missile (SC 13).',
          'Innate spell ability: Magic shield (SC 13).',
          'Innate spell ability: Sleep (SC 13).',
          'Innate spell ability: Phantasm (SC 13).',
          'Innate aura: Anti-magic field (blocks all magic and negates magical item bonuses).'
        ]);
      case 'Poison': {
        const m = pickRandom(['bite or melee strike', "a 10' venomous spray (Reflex save)", "a 30' ranged spit"]);
        const p = pickRandom([
          'DC 10 Fort save or suffer 1d6 Stamina drain and 1d3 hp damage.',
          'DC 10 Fort save or suffer 1d6 Agility loss.',
          'DC 10 Fort save or suffer 1d8 Intelligence loss.',
          'DC 10 Fort save or suffer -2d3 Strength loss.',
          'DC 5 Fort save or blinded for 1d3 rounds.',
          'DC 15 Fort save or paralyzed for 1d3 rounds.',
          'DC 12 Fort save or take 1d4 poison damage per round.',
          'DC 15 Fort save or take 2d6 poison damage.'
        ]);
        return `Delivered via ${m}: ${p}`;
      }
      case 'Gas':
        return pickRandom([
          "Exhales a 30' poisonous cloud dealing 1d4 damage per round for 3 rounds.",
          "Exhales a 30' sleep gas cloud (DC 10 Will save each round or fall into slumber).",
          "Exhales a 30' dizzying vapor imposing a -1d Action Die penalty."
        ]);
      case 'Plague':
        return `Everyone in melee range must make a DC 15 Fort save or catch wasting fever (${pickRandom(['Dwarves', 'Elves', 'Halflings'])} are immune).`;
      case 'Spider':
        return "Climbs sheer walls (+20' climb) and leaps 30'. Shoots webbing at a 10' area (DC 15 Reflex save or entangled: -15' speed, -1d attacks, DC 15 Str to break free).";
      case 'Spitting':
        return pickRandom([
          "Spits venom up to 30' (DC 15 Reflex save or take 1d6 poison damage).",
          "Spits caustic acid up to 30' (DC 15 Reflex save or 1d4 acid damage for 1d3 rounds).",
          "Spits sticky resin up to 30' (DC 15 Reflex save or suffer -1d to all action dice).",
          "Spits pheromone attractant up to 30' (DC 15 Reflex save or 1d3 more beasts appear).",
          "Spits noxious stench up to 30' (DC 15 Reflex save or lose turn and retch).",
          "Spits stupefying narcotic fluid up to 30' (DC 15 Reflex save or fall into a stupor)."
        ]);
      case 'Healer':
        return pickRandom([
          "Radiates a regenerative aura in a 10' radius (restores 2 hp/round to allies).",
          "Emits an area healing burst in a 5' radius (restores 4 hp as an action).",
          'Channels dark mending, healing an ally for 2 HD as an action.'
        ]);
      default:
        return null;
    }
  }

  function rollBeastBaseSubtable(base) {
    if (!base) return null;
    if (base.name === 'Birds, Large' || base.name === 'Birds') {
      return pickRandom([
        'Flock of black ravens and crows that circle and grow in number before striking.',
        'Solitary cave raptor diving silently from above with razor claws.',
        'Scavenger vulture circling patient and hungry above wounded prey.',
        'Looming coastal pelican with a gaping pouch and stabbing beak.',
        'Tall marsh heron with an impaling spear-beak.'
      ]);
    }
    if (base.name === 'Women' || base.name === 'Hags') {
      const s = pickRandom(['scaled skin', 'fish scales', 'dark feathers', 'ink-black skin', 'violet skin', 'corpse-white skin']);
      const h = pickRandom(['writhing serpents', 'slimy tentacles', 'matted dreads', 'crimson locks', 'pitch-black tresses']);
      const w = pickRandom([
        'a poison dagger (DC 15 Fort or sleep)',
        'fangs and claws (bite 1d6, claw 1d4)',
        "a 10' reach whip",
        'a short sword (1d6)',
        'a virulent poison dagger (DC 15 Fort or 1d6 dmg)'
      ]);
      return `Supernatural hag with ${s} and ${h} for hair, armed with ${w}. Magic affects only males.`;
    }
    if (base.name === 'Men') {
      return `Armed with ${pickRandom(['a short sword +1 melee (1d6)', 'a heavy club +2 melee (1d4)', 'a hunting spear +1 melee (1d8)', 'a shortbow +2 ranged (1d6)', 'a jagged dagger +2 melee (1d4)'])}. Borderland brigands and ruin scavengers.`;
    }
    if (base.name === 'Goblins') {
      return `Armed with ${pickRandom(['a jagged short sword (1d6)', 'a thrusting spear (1d8)', 'a sling (1d4)', 'a spiked club (1d4)'])}. Spiteful subterranean ambush predators.`;
    }
    if (base.name === 'Elves') {
      return `Armed with ${pickRandom(['a crude longbow (1d6)', 'a crude short sword (1d6)', 'a wooden spear (1d8)'])}. Twisted fey immune to charm and sleep.`;
    }
    if (base.name === 'Ghost') {
      return `Restless crypt spirit. ${pickRandom([
        'Psychic scream (DC 15 Will or 1d4 dmg).',
        'Hurls telekinetic debris (+5 ranged, 1d4 dmg).',
        'Aura of madness (DC 15 Will or lose 1d3 Int).',
        'Turns invisible as an action and reappears to strike.'
      ])} Immune to non-magical weapons.`;
    }
    if (base.name === 'Spiders, large' || base.name === 'Spiders') {
      return `Stealthy web-spinner. Venomous bite: ${pickRandom([
        'DC 10 Fort or 1d6 Sta drain + 1d3 hp.',
        'DC 10 Fort or 1d6 Agi loss.',
        'DC 10 Fort or 1d8 Int loss.',
        'DC 5 Fort or blinded 1d3 rounds.',
        'DC 15 Fort or paralyzed 1d3 rounds.',
        'DC 15 Fort or 2d6 poison damage.'
      ])}`;
    }
    return null;
  }

  function getCleanBeastBaseDesc(base) {
    if (!base) return '';
    const raw = String(base.desc || '');
    let cleaned = raw;
    if (/Init\s+[+-]?\d+/i.test(raw)) {
      const alMatch = raw.match(/AL\s+[LNC]\.?(?:\s*\([^)]*\))?/i);
      if (alMatch && alMatch.index !== undefined) {
        let cut = alMatch.index + alMatch[0].length;
        const critAfter = raw.substring(cut).match(/^\s*(?:;\s*)?Crit\s+[^;.\n]+[.;]?/i);
        if (critAfter) cut += critAfter[0].length;
        cleaned = raw.substring(cut).trim();
      } else {
        cleaned = '';
      }
    }
    cleaned = cleanBeastMarkdownText(cleaned);
    if (!cleaned || cleaned.length < 6) {
      cleaned = `${base.name} lurking in the wild borderlands, driven by savage predatory instincts.`;
    }
    return cleaned;
  }

  function rollBeastomaticMonster(targetLevel = 1) {
    const DATA = window.BEASTOMATIC_DATA;
    if (!DATA || !Array.isArray(DATA.types) || !Array.isArray(DATA.powers)) return null;
    const lvl = Math.max(0, Math.min(10, parseInt(targetLevel, 10) || 0));
    const base = pickRandom(DATA.types);
    const p1 = pickRandom(DATA.powers);
    let p2 = null;
    if (lvl >= 5 && DATA.powers.length > 1) {
      do { p2 = pickRandom(DATA.powers); } while (p2 && p2.id === p1.id);
    }

    const p1Word = pickRandom(Array.from(new Set([p1.name, ...(p1.alts || [])])));
    const p2Word = p2 ? pickRandom(Array.from(new Set([p2.name, ...(p2.alts || [])]))) : '';
    const baseWord = pickRandom(Array.from(new Set([base.name, ...(base.alts || [])])));
    const name = [p1Word, p2Word, baseWord].filter(Boolean).join(' ');

    const scaling = getBeastLevelScaling(lvl);
    const sb = scaling.statBonus;
    const m1 = (p1 && p1.mods) || {};
    const m2 = (p2 && p2.mods) || {};

    const finalAC = (base.ac || 10) + (m1.ac || 0) + (m2.ac || 0) + sb;
    const finalInit = (base.init || 0) + (m1.init || 0) + (m2.init || 0) + sb;
    const finalFort = ((base.sv && base.sv.fort) || 0) + (m1.fort || 0) + (m2.fort || 0) + sb;
    const finalRef = ((base.sv && base.sv.ref) || 0) + (m1.ref || 0) + (m2.ref || 0) + sb;
    const finalWill = ((base.sv && base.sv.will) || 0) + (m1.will || 0) + (m2.will || 0) + sb;
    const finalHD = scaleBeastHD(base.hd || '1d8', (m1.hd || 0) + (m2.hd || 0) + scaling.hdDice);

    let rolledHp = 5;
    const hdMatch = String(finalHD).match(/(\d+)d(\d+)(?:\+(\d+))?/);
    if (hdMatch) {
      const n = parseInt(hdMatch[1], 10);
      const d = parseInt(hdMatch[2], 10);
      const mod = hdMatch[3] ? parseInt(hdMatch[3], 10) : 0;
      rolledHp = Math.max(1, rollDice(n, d) + mod);
    }

    const finalAtk = bumpBeastAttack(base.atk || 'bite +0 melee (1d4)', sb, sb);
    const finalQty = scaleBeastQuantity(base.qty || '1', lvl);
    const spList = [];
    if (base.sp) spList.push(base.sp);
    if (p1) spList.push(p1.name);
    if (p2) spList.push(p2.name);

    const stats = {
      ac: finalAC,
      init: fmtSigned(finalInit),
      hd: finalHD,
      hp: rolledHp,
      mv: base.mv || "30'",
      act: base.act || '1d20',
      atk: finalAtk,
      qty: finalQty,
      fort: fmtSigned(finalFort),
      ref: fmtSigned(finalRef),
      will: fmtSigned(finalWill),
      al: base.al || 'C',
      crit: base.crit || 'M/d8',
      sp: spList.join(', ') || 'None'
    };

    const baseDesc = scaleBeastDescStats(rollBeastBaseSubtable(base) || getCleanBeastBaseDesc(base), sb);
    const p1Desc = scaleBeastDescStats(rollBeastPowerSubtable(p1) || cleanBeastMarkdownText(p1.desc || ''), sb);
    const p2Desc = p2 ? scaleBeastDescStats(rollBeastPowerSubtable(p2) || cleanBeastMarkdownText(p2.desc || ''), sb) : '';
    const encounter = pickRandom(DATA.encounters) || '';
    const weakness = pickRandom(DATA.weaknesses) || '';
    const spoils = pickRandom(DATA.treasures) || '';

    const statLine = `Init ${stats.init}; Atk ${stats.atk}; AC ${stats.ac}; HD ${stats.hd} (${stats.hp} hp); MV ${stats.mv}; Act ${stats.act}; SP ${stats.sp}; SV Fort ${stats.fort}, Ref ${stats.ref}, Will ${stats.will}; AL ${stats.al}; Crit ${stats.crit}.`;

    const cardText = [
      `${name.toUpperCase()} (${stats.qty}) [Lvl ${lvl}]`,
      statLine,
      baseDesc,
      p2Desc ? `${p1Desc} ${p2Desc}` : p1Desc,
      encounter ? `Encounter: ${encounter}` : '',
      weakness ? `Weakness: ${weakness}` : '',
      spoils ? `Spoils: ${spoils}` : ''
    ].filter(Boolean).join('\n\n');

    const standeeNotes = `AC ${stats.ac} | MV ${stats.mv} | Atk ${stats.atk}\nSV F${stats.fort} R${stats.ref} W${stats.will} | SP: ${stats.sp}${weakness ? `\nWeak: ${weakness}` : ''}`;

    const iconId = BEAST_ICON_MAP[base.name] || 'goblin-head';

    return {
      level: lvl,
      name,
      baseName: base.name,
      iconId,
      stats,
      statLine,
      cardText,
      standeeNotes
    };
  }

  function ensureMonstersFolder(host) {
    if (!host || typeof host.getActiveFolders !== 'function' || typeof host.createCustomFolderForCurrentRole !== 'function') {
      return null;
    }
    const existing = host.getActiveFolders().find(f => f && f.isCustom && String(f.name || '').trim().toLowerCase() === 'monsters');
    if (existing) return existing;
    return host.createCustomFolderForCurrentRole('Monsters');
  }

  function spawnBeastomaticMonster(host, targetLevel = 1) {
    if (!host || host.currentUserRole !== 'gm') return null;
    if (typeof host.spawnMapSheet !== 'function') return null;
    const monster = rollBeastomaticMonster(targetLevel);
    if (!monster) return null;

    const monstersFolder = ensureMonstersFolder(host);
    const cardTitle = `${monster.name} (${monster.stats.qty})`;

    const cardEl = host.spawnMapSheet({
      paperFormat: 'card',
      paperStock: 'goldenrod',
      gridMode: 'blank',
      silentFeed: true,
      title: cardTitle,
      sharedWithAll: false,
      onTable: true,
      folderId: monstersFolder ? monstersFolder.id : null,
      toolsOpen: false,
      textBoxes: [
        {
          id: `tb-beast-${Date.now()}`,
          x: 10,
          y: 8,
          w: 398,
          h: 234,
          text: monster.cardText,
          color: '#38145c',
          fontSize: 10
        }
      ]
    }, false);

    if (!cardEl) return null;

    if (monstersFolder) {
      cardEl.dataset.folderId = monstersFolder.id;
    }
    cardEl.dataset.onTable = 'true';
    cardEl.dataset.sharedWithAll = 'false';
    cardEl.dataset.hiddenFromPlayers = 'true';
    cardEl.dataset.shownToAll = 'false';
    if (typeof host.syncSheetVisibility === 'function') host.syncSheetVisibility(cardEl);
    if (window.updateBroadcastButton) window.updateBroadcastButton(cardEl);
    if (typeof host.renderFolderTabs === 'function') host.renderFolderTabs();

    // Place a creature standee right on top of the monster Index Card
    const mapId = cardEl.dataset.mapId || '';
    const cardLeft = Number.isFinite(parseFloat(cardEl.style.left)) ? parseFloat(cardEl.style.left) : (cardEl.offsetLeft || 1200);
    const cardTop = Number.isFinite(parseFloat(cardEl.style.top)) ? parseFloat(cardEl.style.top) : (cardEl.offsetTop || 1500);
    const mapU = 352;
    const mapV = 62;
    const viewX = cardLeft + mapU;
    const viewY = cardTop + 28 + mapV;
    const invDeg = (360 - (((host.currentViewRotation || 0) % 360 + 360) % 360)) % 360;
    const wp = typeof host.rotatePointCW === 'function'
      ? host.rotatePointCW(viewX, viewY, 1500, 1500, invDeg)
      : { x: viewX, y: viewY };

    const resolvedIcon = typeof host.resolveIconId === 'function' ? host.resolveIconId(monster.iconId) : monster.iconId;
    const standee = {
      id: `standee-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      charId: null,
      name: monster.name,
      iconId: resolvedIcon,
      sizeMult: 1,
      customColor: '#8b1e24',
      ownerId: host.localOwnerId || 'gm',
      ownerColor: typeof host.getLocalOwnerColor === 'function' ? host.getLocalOwnerColor() : '#8b1e24',
      hp: String(monster.stats.hp),
      maxHp: String(monster.stats.hp),
      notes: monster.standeeNotes,
      mapId: mapId || null,
      mapU,
      mapV,
      x: Math.max(60, Math.min(2940, Math.round(wp.x))),
      y: Math.max(60, Math.min(2940, Math.round(wp.y)))
    };

    if (Array.isArray(host.standees)) {
      host.standees.push(standee);
    }
    if (typeof host.renderTableStandees === 'function') host.renderTableStandees();
    if (typeof host.scheduleAutoSave === 'function') host.scheduleAutoSave();

    return { monster, cardEl, standee, folder: monstersFolder };
  }

  let savedBeastLevel = 1;
  try {
    const raw = parseInt(localStorage.getItem('dankelf_beastomatic_level') || '1', 10);
    if (Number.isFinite(raw) && raw >= 0 && raw <= 10) savedBeastLevel = raw;
  } catch (_) {}

  window.DarkElf.dccAbilityMod = dccAbilityMod;
  window.DarkElf.buildZeroLevelPrefilledValues = buildZeroLevelPrefilledValues;
  window.DarkElf.rollBeastomaticMonster = rollBeastomaticMonster;
  window.DarkElf.spawnBeastomaticMonster = (lvl) => spawnBeastomaticMonster(systemHost, lvl);
  window.DarkElf.registerSystem = registerSystem;
  window.DarkElf.getActiveSystem = getActiveSystem;
  window.DarkElf.setActiveSystem = setActiveSystem;
  window.DarkElf.renderSystemPopover = renderSystemPopover;
  window.DarkElf.initSystems = function(host) {
    systemHost = host || {};
    renderSystemPopover();
    return {
      registerSystem,
      getActiveSystem,
      setActiveSystem,
      renderSystemPopover,
      closeSystemPopover
    };
  };

  // Register default Dungeon Crawl Classics (DCC RPG) system module
  registerSystem({
    id: 'dcc',
    name: 'Dungeon Crawl Classics',
    shortLabel: 'DCC',
    menuTitle: 'DCC System Tools',
    getItems: (host) => [
      {
        id: 'btn-sys-dcc-char',
        label: 'Character Sheet (Lvl 1+)',
        title: 'Create a standard DCC Level 1+ character sheet',
        action: () => {
          if (host && typeof host.createNewCharacter === 'function') {
            host.createNewCharacter(true);
          } else if (window.createNewCharacter) {
            window.createNewCharacter(true);
          }
        }
      },
      { kind: 'divider', label: '0-Level Funnel' },
      {
        id: 'btn-sys-dcc-zero-blank',
        label: 'Create 0-Level Character',
        title: 'Create a blank DCC 0-level character sheet',
        action: () => spawnZeroLevelCharacter(host, false)
      },
      {
        id: 'btn-sys-dcc-zero-filled',
        label: 'Pre-Filled 0-Level Character',
        title: 'Roll 1 complete DCC 0-level peasant (3d6 stats, occupation, augur, gear, HP, cp)',
        action: () => spawnZeroLevelCharacter(host, true)
      },
      {
        id: 'btn-sys-dcc-zero-four',
        label: '4 Pre-Filled 0-Level Characters',
        title: 'Roll a 4-peasant DCC funnel mob on 0-level sheets',
        action: () => spawnFourZeroLevelCharacters(host)
      },
      { kind: 'divider', label: 'Judge — Beast-o-Matic', gmOnly: true },
      {
        kind: 'custom',
        gmOnly: true,
        render: (h, closePop) => {
          const wrap = document.createElement('div');
          wrap.className = 'system-beast-controls';

          const lvlRow = document.createElement('label');
          lvlRow.className = 'system-beast-lvl-row';
          lvlRow.innerHTML = '<span>Party Level</span>';
          const sel = document.createElement('select');
          sel.id = 'select-sys-beast-level';
          sel.className = 'system-beast-lvl-select';
          sel.setAttribute('aria-label', 'Beast-o-Matic party level');
          for (let lv = 0; lv <= 10; lv++) {
            const opt = document.createElement('option');
            opt.value = String(lv);
            opt.textContent = `Lvl ${lv}`;
            if (lv === savedBeastLevel) opt.selected = true;
            sel.appendChild(opt);
          }
          sel.addEventListener('pointerdown', (e) => e.stopPropagation());
          sel.addEventListener('click', (e) => e.stopPropagation());
          sel.addEventListener('change', (e) => {
            e.stopPropagation();
            savedBeastLevel = parseInt(sel.value, 10) || 0;
            try { localStorage.setItem('dankelf_beastomatic_level', String(savedBeastLevel)); } catch (_) {}
          });
          lvlRow.appendChild(sel);
          wrap.appendChild(lvlRow);

          const rollBtn = document.createElement('button');
          rollBtn.type = 'button';
          rollBtn.id = 'btn-sys-dcc-beastomatic';
          rollBtn.className = 'footer-action-btn';
          rollBtn.textContent = 'Beast-o-Matic Monster';
          rollBtn.title = 'Roll a Hexanomicon chaos monster Index Card + Standee on table and in Monsters folder (Judge only)';
          rollBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            spawnBeastomaticMonster(h, savedBeastLevel);
            if (typeof closePop === 'function') closePop();
          });
          wrap.appendChild(rollBtn);
          return wrap;
        }
      }
    ]
  });
})();
