import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import connect from '../../lib/mongodb';
import PartNameDirectory from '../../models/PartNameDirectory';
import PartReference from '../../models/PartReference';

// Re-evaluates partNameId links on partreferences against the part-names
// directory. POST runs dry-run by default; add ?apply=true to write changes.
// Matching rules mirror scripts/migrate-classification-ids.ts:
//   - name match across nameUA/nameRU/alternativeNameUA/alternativeNameRU
//   - hierarchy scope by groupId/subgroupId/componentId when resolved
//   - primary names (nameUA/nameRU) preferred over alternative-name matches
//   - part names without componentId are allowed (component is optional)
export async function POST(request: NextRequest) {
  try {
    await connect();
    const apply = new URL(request.url).searchParams.get('apply') === 'true';

    const partNames = await PartNameDirectory.find({}).lean();
    const references = await PartReference.find({}).lean();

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

    const norm = (v: any) => String(v || '').trim().toLowerCase();
    const nameFields = (pn: any) => [pn.nameUA, pn.nameRU, pn.alternativeNameUA, pn.alternativeNameRU]
      .map((v) => String(v || '').trim());
    const matchesPrimary = (pn: any, nameSet: Set<string>) =>
      [pn.nameUA, pn.nameRU].map((v) => String(v || '').trim()).some((v) => nameSet.has(v));

    const changes: Array<{ id: string; partNumber: string; from: string | null; to: string; pnName: string }> = [];
    const issues: Array<{ id: string; partNumber: string; reason: string }> = [];
    let scanned = 0;

    for (const ref of references) {
      scanned++;
      const refNames = [ref.nameUA, ref.nameRU, ref.alternativeNameUA, ref.alternativeNameRU]
        .map((v) => String(v || '').trim())
        .filter(Boolean);
      if (refNames.length === 0) continue;
      const nameSet = new Set(refNames);

      const componentId = ref.componentId ? String(ref.componentId) : 'none';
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

      const nameMatches = pool.filter((pn: any) => nameFields(pn).some((v) => nameSet.has(v)));

      const hasHierarchy = Boolean(ref.groupId || ref.subgroupId || ref.componentId);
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
      const candidates = hasHierarchy ? nameMatches.filter(idScope) : nameMatches.filter(textScope);

      const primary = candidates.filter((pn: any) => matchesPrimary(pn, nameSet));
      const finalCandidates = primary.length > 0 ? primary : candidates;
      const unique = Array.from(new Map(finalCandidates.map((c: any) => [String(c._id), c])).values());

      const currentId = ref.partNameId ? String(ref.partNameId) : null;
      if (unique.length === 1) {
        const newId = String(unique[0]._id);
        if (currentId !== newId) {
          changes.push({
            id: String(ref._id),
            partNumber: ref.partNumber || '',
            from: currentId,
            to: newId,
            pnName: unique[0].nameUA || ''
          });
          if (apply) {
            await PartReference.updateOne(
              { _id: ref._id },
              { $set: { partNameId: new Types.ObjectId(newId) } }
            );
          }
        }
      } else if (!currentId) {
        issues.push({
          id: String(ref._id),
          partNumber: ref.partNumber || '',
          reason: unique.length > 1 ? 'ambiguous partName' : 'unresolved partName'
        });
      }
    }

    return NextResponse.json({
      mode: apply ? 'APPLY' : 'DRY-RUN',
      scanned,
      changes: changes.length,
      issues: issues.length,
      sample: changes.slice(0, 30),
      issueSample: issues.slice(0, 30)
    });
  } catch (error) {
    console.error('relink-part-names error:', error);
    return NextResponse.json({ error: 'Failed to relink part names' }, { status: 500 });
  }
}
