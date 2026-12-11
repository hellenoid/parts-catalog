/**
 * Migration: backfill ID-based classification links.
 *
 * Resolves legacy text fields (group/category/subgroup/component + name fields)
 * to *_id references for:
 *   subgroups.groupId, partcomponents.groupId/subgroupId,
 *   partnamedirectories.groupId/subgroupId/componentId,
 *   partreferences.partNameId/groupId/subgroupId/componentId.
 *
 * Ambiguous or unresolvable records are NOT guessed — they are reported.
 *
 * Run: npx ts-node scripts/migrate-classification-ids.ts [--apply]
 * Without --apply the script runs in dry-run mode (report only).
 */
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });

import connect from '../app/api/lib/mongodb';
import Group from '../app/api/models/Group';
import Subgroup from '../app/api/models/Subgroup';
import PartComponent from '../app/api/models/PartComponent';
import PartNameDirectory from '../app/api/models/PartNameDirectory';
import PartReference from '../app/api/models/PartReference';
import { Types } from 'mongoose';

const APPLY = process.argv.includes('--apply');

interface Issue {
  collection: string;
  id: string;
  reason: string;
  detail?: string;
}

const issues: Issue[] = [];
const stats = {
  groups: 0,
  subgroupsScanned: 0,
  subgroupsUpdated: 0,
  componentsScanned: 0,
  componentsUpdated: 0,
  partNamesScanned: 0,
  partNamesUpdated: 0,
  referencesScanned: 0,
  referencesUpdated: 0,
  referencesPartNameLinked: 0
};

async function main() {
  await connect();
  console.log(`Mode: ${APPLY ? 'APPLY' : 'DRY-RUN'}`);

  // ---------- 1. Groups: index by names ----------
  const groups = await Group.find({}).lean();
  stats.groups = groups.length;
  const groupByName = new Map<string, any[]>();
  for (const g of groups) {
    for (const n of [g.nameUA, g.nameRU]) {
      if (!n) continue;
      const key = String(n).trim();
      const arr = groupByName.get(key) || [];
      if (!arr.some((x: any) => String(x._id) === String(g._id))) arr.push(g);
      groupByName.set(key, arr);
    }
  }
  for (const [name, arr] of groupByName) {
    if (arr.length > 1) {
      issues.push({
        collection: 'groups',
        id: arr.map((g: any) => String(g._id)).join(','),
        reason: 'duplicate group name',
        detail: name
      });
    }
  }
  console.log(`Groups: ${groups.length}`);

  const resolveGroup = async (name?: string | null) => {
    if (!name) return null;
    const arr = groupByName.get(String(name).trim()) || [];
    return arr.length === 1 ? arr[0] : null;
  };

  // ---------- 2. Subgroups: groupId ----------
  const subgroups = await Subgroup.find({}).lean();
  stats.subgroupsScanned = subgroups.length;
  const subgroupById = new Map<string, any>();
  const subgroupCandidates = new Map<string, any[]>();

  for (const sg of subgroups) {
    subgroupById.set(String(sg._id), sg);
    if (!sg.groupId) {
      const group = await resolveGroup(sg.category);
      if (group) {
        if (APPLY) {
          await Subgroup.updateOne({ _id: sg._id }, { $set: { groupId: group._id, category: group.nameUA } });
        }
        sg.groupId = group._id;
        sg.category = group.nameUA;
        stats.subgroupsUpdated++;
      } else if (sg.category) {
        issues.push({ collection: 'subgroups', id: String(sg._id), reason: 'unresolved group', detail: sg.category });
      }
    }
    // index for later lookups: key = groupId|nameUA and groupId|nameRU
    const gid = sg.groupId ? String(sg.groupId) : 'none';
    for (const n of [sg.nameUA, sg.nameRU]) {
      if (!n) continue;
      const key = `${gid}|${String(n).trim()}`;
      const arr = subgroupCandidates.get(key) || [];
      if (!arr.some((x: any) => String(x._id) === String(sg._id))) arr.push(sg);
      subgroupCandidates.set(key, arr);
    }
  }
  console.log(`Subgroups: scanned ${stats.subgroupsScanned}, updated ${stats.subgroupsUpdated}`);

  const findSubgroup = async (name: string | null | undefined, groupId?: Types.ObjectId | null) => {
    if (!name) return null;
    const gid = groupId ? String(groupId) : 'none';
    const arr = subgroupCandidates.get(`${gid}|${String(name).trim()}`) || [];
    if (arr.length === 1) return arr[0];
    if (arr.length > 1) return { __ambiguous: true, count: arr.length };
    // fallback: search by name across all groups
    const all = await Subgroup.find({ $or: [{ nameUA: name }, { nameRU: name }] }).limit(5).lean();
    if (all.length === 1) return all[0];
    return null;
  };

  // ---------- 3. PartComponents: groupId/subgroupId ----------
  const components = await PartComponent.find({}).lean();
  stats.componentsScanned = components.length;
  const componentById = new Map<string, any>();
  const componentCandidates = new Map<string, any[]>();

  for (const c of components) {
    componentById.set(String(c._id), c);
    // resolve parent first
    let subgroup: any = null;
    if (c.subgroupId) {
      subgroup = subgroupById.get(String(c.subgroupId)) || null;
    }
    if (!subgroup && (c.subgroup || c.group)) {
      const g = await resolveGroup(c.group);
      subgroup = await findSubgroup(c.subgroup, g?._id || null);
      if (subgroup && subgroup.__ambiguous) {
        issues.push({ collection: 'partcomponents', id: String(c._id), reason: 'ambiguous subgroup', detail: `${c.group} / ${c.subgroup}` });
        subgroup = null;
      }
      if (subgroup) {
        c.subgroupId = subgroup._id;
        c.groupId = subgroup.groupId || g?._id || null;
        c.subgroup = subgroup.nameUA;
        c.group = (subgroup as any).category || g?.nameUA || c.group;
      }
    }
    if (!c.groupId && c.group) {
      const g = await resolveGroup(c.group);
      if (g) c.groupId = g._id;
    }
    if (!c.subgroupId && !c.groupId) {
      issues.push({ collection: 'partcomponents', id: String(c._id), reason: 'unresolved parent', detail: `${c.group} / ${c.subgroup}` });
    } else {
      const changed = APPLY;
      if (APPLY && (c.subgroupId || c.groupId)) {
        await PartComponent.updateOne({ _id: c._id }, { $set: { groupId: c.groupId || null, subgroupId: c.subgroupId || null, group: c.group, subgroup: c.subgroup } });
      }
      stats.componentsUpdated++;
      void changed;
    }

    const key = `${c.subgroupId ? String(c.subgroupId) : 'none'}|${String(c.nameUA || '').trim()}`;
    const arr = componentCandidates.get(key) || [];
    arr.push(c);
    componentCandidates.set(key, arr);
    const keyRU = `${c.subgroupId ? String(c.subgroupId) : 'none'}|${String(c.nameRU || '').trim()}`;
    if (keyRU !== key) {
      const arrRU = componentCandidates.get(keyRU) || [];
      arrRU.push(c);
      componentCandidates.set(keyRU, arrRU);
    }
  }
  console.log(`PartComponents: scanned ${stats.componentsScanned}, updated ${stats.componentsUpdated}`);

  const findComponent = async (name: string | null | undefined, subgroupId?: Types.ObjectId | null) => {
    if (!name) return null;
    const sid = subgroupId ? String(subgroupId) : 'none';
    const arr = componentCandidates.get(`${sid}|${String(name).trim()}`) || [];
    if (arr.length === 1) return arr[0];
    if (arr.length > 1) return { __ambiguous: true, count: arr.length };
    const all = await PartComponent.find({ $or: [{ nameUA: name }, { nameRU: name }] }).limit(5).lean();
    if (all.length === 1) return all[0];
    return null;
  };

  // ---------- 4. PartNameDirectory ----------
  const partNames = await PartNameDirectory.find({}).lean();
  stats.partNamesScanned = partNames.length;
  const partNameById = new Map<string, any>();
  const partNameCandidates = new Map<string, any[]>();

  for (const pn of partNames) {
    partNameById.set(String(pn._id), pn);

    // resolve hierarchy: group -> subgroup -> component (component is optional)
    const g = await resolveGroup(pn.group);
    const sg = pn.category ? await findSubgroup(pn.category, g?._id || null) : null;
    if (sg && sg.__ambiguous) {
      issues.push({ collection: 'partnamedirectories', id: String(pn._id), reason: 'ambiguous subgroup', detail: `${pn.group} / ${pn.category}` });
    }

    let component: any = null;
    if (pn.componentId) {
      component = componentById.get(String(pn.componentId)) || null;
    }
    if (!component && pn.component && sg && !sg.__ambiguous) {
      component = await findComponent(pn.component, sg._id);
      if (component && component.__ambiguous) {
        issues.push({ collection: 'partnamedirectories', id: String(pn._id), reason: 'ambiguous component', detail: `${pn.group} / ${pn.category} / ${pn.component}` });
        component = null;
      }
    }
    if (component) {
      pn.componentId = component._id;
      pn.subgroupId = component.subgroupId || sg?._id || null;
      pn.groupId = component.groupId || sg?.groupId || g?._id || null;
      pn.component = component.nameUA;
      pn.category = sg?.nameUA || (await Subgroup.findById(component.subgroupId).lean())?.nameUA || pn.category;
      pn.group = g?.nameUA || pn.group;
    } else {
      // no component (optional level) — still link group/subgroup when possible
      pn.subgroupId = sg && !sg.__ambiguous ? sg._id : pn.subgroupId || null;
      pn.groupId = (sg && !sg.__ambiguous ? sg.groupId : null) || g?._id || pn.groupId || null;
      if (sg && !sg.__ambiguous) pn.category = sg.nameUA;
      if (g) pn.group = g.nameUA;
      if (pn.component && !component) {
        issues.push({ collection: 'partnamedirectories', id: String(pn._id), reason: 'unresolved component', detail: `${pn.group} / ${pn.category} / ${pn.component}` });
      }
    }
    if (!pn.componentId && !pn.groupId && !pn.subgroupId) {
      issues.push({ collection: 'partnamedirectories', id: String(pn._id), reason: 'unresolved hierarchy', detail: `${pn.group} / ${pn.category} / ${pn.component}` });
    } else if (APPLY) {
      await PartNameDirectory.updateOne({ _id: pn._id }, {
        $set: {
          groupId: pn.groupId || null,
          subgroupId: pn.subgroupId || null,
          componentId: pn.componentId || null,
          group: pn.group,
          category: pn.category,
          component: pn.component
        }
      });
      stats.partNamesUpdated++;
    }

    const keyUA = `${pn.componentId ? String(pn.componentId) : 'none'}|${String(pn.nameUA || '').trim()}`;
    const arrUA = partNameCandidates.get(keyUA) || [];
    arrUA.push(pn);
    partNameCandidates.set(keyUA, arrUA);
    const keyRU = `${pn.componentId ? String(pn.componentId) : 'none'}|${String(pn.nameRU || '').trim()}`;
    if (keyRU !== keyUA) {
      const arrRU = partNameCandidates.get(keyRU) || [];
      arrRU.push(pn);
      partNameCandidates.set(keyRU, arrRU);
    }
  }
  console.log(`PartNames: scanned ${stats.partNamesScanned}, updated ${stats.partNamesUpdated}`);

  // ---------- 5. PartReferences ----------
  const references = await PartReference.find({}).lean();
  stats.referencesScanned = references.length;

  // Index part names by componentId and subgroupId for fast lookup.
  // Part names without componentId belong to the whole subgroup, so refs with
  // a resolved component must still see them — hence the second index.
  const partNamesByComponent = new Map<string, any[]>();
  const partNamesBySubgroup = new Map<string, any[]>();
  for (const pn of partNames) {
    const cKey = pn.componentId ? String(pn.componentId) : 'none';
    const cArr = partNamesByComponent.get(cKey) || [];
    cArr.push(pn);
    partNamesByComponent.set(cKey, cArr);

    const sKey = pn.subgroupId ? String(pn.subgroupId) : 'none';
    const sArr = partNamesBySubgroup.get(sKey) || [];
    sArr.push(pn);
    partNamesBySubgroup.set(sKey, sArr);
  }

  for (const ref of references) {
    const refNames = [ref.nameUA, ref.nameRU, ref.alternativeNameUA, ref.alternativeNameRU]
      .map((v) => String(v || '').trim())
      .filter(Boolean);

    // resolve component/subgroup/group independently (for refs without partName)
    let component: any = null;
    let subgroup: any = null;
    let group: any = null;

    if (ref.componentId) {
      component = componentById.get(String(ref.componentId)) || null;
    }
    if (!component && (ref.component || ref.category || ref.group)) {
      group = await resolveGroup(ref.group || ref.category);
      subgroup = await findSubgroup(ref.category || ref.component, group?._id || null);
      if (subgroup && subgroup.__ambiguous) {
        issues.push({ collection: 'partreferences', id: String(ref._id), reason: 'ambiguous subgroup', detail: `${ref.group} / ${ref.category}` });
        subgroup = null;
      }
      component = await findComponent(ref.component, subgroup?._id || null);
      if (component && component.__ambiguous) {
        issues.push({ collection: 'partreferences', id: String(ref._id), reason: 'ambiguous component', detail: `${ref.group} / ${ref.category} / ${ref.component}` });
        component = null;
      }
      if (!group && component) group = await resolveGroup(component.group);
      if (!subgroup && component?.subgroupId) subgroup = subgroupById.get(String(component.subgroupId)) || null;
      if (component) {
        ref.componentId = component._id;
        ref.subgroupId = component.subgroupId || subgroup?._id || null;
        ref.groupId = component.groupId || subgroup?.groupId || group?._id || null;
        ref.component = component.nameUA;
        ref.category = subgroup?.nameUA || component.subgroup || ref.category;
        ref.group = group?.nameUA || component.group || ref.group;
      } else if (subgroup) {
        ref.subgroupId = subgroup._id;
        ref.groupId = subgroup.groupId || group?._id || null;
        ref.category = subgroup.nameUA;
        ref.group = group?.nameUA || subgroup.category || ref.group;
      } else if (group) {
        ref.groupId = group._id;
        ref.group = group.nameUA;
      }
    }

    // resolve partNameId (re-evaluated on every run so mis-linked refs are repaired)
    if (refNames.length > 0) {
      const componentId = ref.componentId ? String(ref.componentId) : 'none';
      const nameSet = new Set(refNames);
      const seen = new Set<string>();
      const pool: any[] = [];
      for (const pn of [
        ...(partNamesByComponent.get(componentId) || []),
        ...(partNamesBySubgroup.get(ref.subgroupId ? String(ref.subgroupId) : 'none') || [])
      ]) {
        const key = String(pn._id);
        if (!seen.has(key)) {
          seen.add(key);
          pool.push(pn);
        }
      }
      const matchesName = (pn: any) => [pn.nameUA, pn.nameRU, pn.alternativeNameUA, pn.alternativeNameRU]
        .map((v) => String(v || '').trim())
        .some((v) => nameSet.has(v));
      const matchesPrimary = (pn: any) =>
        [pn.nameUA, pn.nameRU].map((v) => String(v || '').trim()).some((v) => nameSet.has(v));
      const nameMatches = pool.filter(matchesName);
      // When the reference already has resolved hierarchy IDs, the part name
      // must belong to the same hierarchy — otherwise identical names in
      // different branches would match ambiguously or incorrectly.
      // A part name without componentId is allowed: component is optional.
      const hasHierarchy = Boolean(ref.groupId || ref.subgroupId || ref.componentId);
      const norm = (v: any) => String(v || '').trim().toLowerCase();
      const textScope = (pn: any) =>
        (!norm(ref.group) || norm(ref.group) === norm(pn.group)) &&
        (!norm(ref.category) || norm(ref.category) === norm(pn.category)) &&
        (!norm(ref.component) || !norm(pn.component) || norm(ref.component) === norm(pn.component));
      const idScope = (pn: any) =>
        (!ref.groupId || !pn.groupId || String(pn.groupId) === String(ref.groupId)) &&
        (!ref.subgroupId || !pn.subgroupId || String(pn.subgroupId) === String(ref.subgroupId)) &&
        (ref.componentId
          ? (!pn.componentId || String(pn.componentId) === String(ref.componentId))
          : !pn.componentId);
      const candidates = hasHierarchy
        ? nameMatches.filter(idScope)
        : nameMatches.filter(textScope);
      // Prefer candidates matching primary names (nameUA/nameRU) over
      // alternative-name-only matches when both exist in scope.
      const primary = candidates.filter(matchesPrimary);
      const finalCandidates = primary.length > 0 ? primary : candidates;
      const unique = Array.from(new Map(finalCandidates.map((c: any) => [String(c._id), c])).values());
      if (unique.length === 1) {
        const newId = unique[0]._id;
        if (String(ref.partNameId || '') !== String(newId)) {
          ref.partNameId = newId;
          stats.referencesPartNameLinked++;
        }
      } else if (!ref.partNameId) {
        issues.push({
          collection: 'partreferences',
          id: String(ref._id),
          reason: unique.length > 1 ? 'ambiguous partName' : 'unresolved partName',
          detail: unique.length > 1 ? (ref.partNumber || '') : `${ref.partNumber || ''} | ${refNames[0] || ''}`
        });
      }
    }

    if (APPLY) {
      await PartReference.updateOne({ _id: ref._id }, {
        $set: {
          partNameId: ref.partNameId || null,
          groupId: ref.groupId || null,
          subgroupId: ref.subgroupId || null,
          componentId: ref.componentId || null,
          group: ref.group || '',
          category: ref.category || '',
          component: ref.component || ''
        }
      });
      stats.referencesUpdated++;
    }
  }
  console.log(`PartReferences: scanned ${stats.referencesScanned}, updated ${stats.referencesUpdated}, partName linked ${stats.referencesPartNameLinked}`);

  // ---------- Report ----------
  const byReason = new Map<string, number>();
  for (const i of issues) byReason.set(`${i.collection}:${i.reason}`, (byReason.get(`${i.collection}:${i.reason}`) || 0) + 1);

  console.log('\n===== MIGRATION REPORT =====');
  console.log(JSON.stringify(stats, null, 2));
  console.log('Issues by type:');
  for (const [k, v] of byReason) console.log(`  ${k}: ${v}`);
  if (issues.length > 0) {
    console.log('\nFirst 50 issues:');
    issues.slice(0, 50).forEach((i) => console.log(`  [${i.collection}] ${i.id} — ${i.reason}${i.detail ? ` (${i.detail})` : ''}`));
    const { writeFileSync } = await import('fs');
    writeFileSync('migration-issues.json', JSON.stringify(issues, null, 2));
    console.log('\nFull issue list written to migration-issues.json');
  }

  // ---------- Duplicate check for unique indexes ----------
  console.log('\nChecking potential unique-index conflicts...');
  const dupChecks: Array<[string, any, Record<string, unknown>]> = [
    ['subgroups.nameUA+groupId', Subgroup, { nameUA: { $gt: '' }, groupId: { $exists: true } }],
    ['subgroups.nameRU+groupId', Subgroup, { nameRU: { $gt: '' }, groupId: { $exists: true } }],
    ['partcomponents.nameUA+subgroupId', PartComponent, { nameUA: { $gt: '' }, subgroupId: { $exists: true } }],
    ['partcomponents.nameRU+subgroupId', PartComponent, { nameRU: { $gt: '' }, subgroupId: { $exists: true } }],
    ['partnames.nameUA+componentId', PartNameDirectory, { nameUA: { $gt: '' }, componentId: { $exists: true } }],
    ['partnames.nameRU+componentId', PartNameDirectory, { nameRU: { $gt: '' }, componentId: { $exists: true } }],
  ];
  for (const [label, model, match] of dupChecks) {
    const field = label.split('.')[0].includes('subgroups') ? 'groupId' : label.split('.')[0].includes('partcomponents') ? 'subgroupId' : 'componentId';
    const nameField = label.split('.')[1].split('+')[0];
    const dups = await model.aggregate([
      { $match: match },
      { $group: { _id: { n: `$${nameField}`, p: `$${field}` }, count: { $sum: 1 } } },
      { $match: { count: { $gt: 1 } } },
      { $limit: 5 }
    ]);
    if (dups.length > 0) {
      console.log(`  CONFLICT ${label}: ${dups.length}+ duplicate groups (e.g. ${JSON.stringify(dups[0]._id)})`);
      issues.push({ collection: label, id: '-', reason: 'unique index conflict', detail: JSON.stringify(dups[0]._id) });
    }
  }

  console.log('\nDone.');
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
