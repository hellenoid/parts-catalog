import { Types } from 'mongoose';
import Group from '../models/Group';
import Subgroup from '../models/Subgroup';
import PartComponent from '../models/PartComponent';
import PartNameDirectory from '../models/PartNameDirectory';
import PartReference from '../models/PartReference';

export interface ResolvedRef {
  id: Types.ObjectId | null;
  nameUA: string;
  nameRU?: string;
  doc: any;
}

export function toObjectId(value: unknown): Types.ObjectId | null {
  if (!value) return null;
  if (value instanceof Types.ObjectId) return value;
  if (typeof value === 'string' && Types.ObjectId.isValid(value)) {
    return new Types.ObjectId(value);
  }
  if (typeof value === 'object' && value !== null && '_id' in value) {
    return toObjectId((value as { _id?: unknown })._id);
  }
  return null;
}

function idOrNameFilter(value: string) {
  return {
    $or: [{ nameUA: value }, { nameRU: value }]
  };
}

function scopeOr(idField: string, id: Types.ObjectId | null | undefined, nameField: string, name?: string | null) {
  const conditions: Record<string, unknown>[] = [];
  if (id) conditions.push({ [idField]: id });
  if (name) conditions.push({ [nameField]: name });
  return conditions.length > 0 ? { $or: conditions } : {};
}

async function findByIdOrName<T>(
  model: any,
  value: string,
  scope: Record<string, unknown> = {}
): Promise<T | null> {
  const id = toObjectId(value);
  if (id) {
    const doc = await model.findById(id).lean();
    if (!doc) return null;
    if (Object.keys(scope).length > 0) {
      const matchesScope = Object.entries(scope).every(([key, expected]) => {
        const actual = (doc as Record<string, unknown>)[key];
        const actualId = toObjectId(actual);
        const expectedId = toObjectId(expected);
        if (actualId && expectedId) return actualId.equals(expectedId);
        return actual === expected;
      });
      if (!matchesScope) return null;
    }
    return doc as T;
  }

  if (!value.trim()) return null;
  return model.findOne({ ...scope, ...idOrNameFilter(value) }).lean() as Promise<T | null>;
}

export async function resolveGroupRef(value?: string | null): Promise<ResolvedRef | null> {
  if (!value) return null;
  const doc = await findByIdOrName<any>(Group, value);
  if (!doc) return null;
  return {
    id: toObjectId(doc._id),
    nameUA: doc.nameUA || '',
    nameRU: doc.nameRU || '',
    doc
  };
}

export async function resolveSubgroupRef(
  value: string | null | undefined,
  group?: { id?: Types.ObjectId | null; nameUA?: string | null } | null
): Promise<ResolvedRef | null> {
  if (!value) return null;
  const groupId = group?.id ?? null;
  const groupName = group?.nameUA ?? null;
  const scopeConditions: Record<string, unknown>[] = [];
  if (groupId) scopeConditions.push({ groupId });
  if (groupName) scopeConditions.push({ category: groupName });
  const scope = scopeConditions.length > 0 ? { $or: scopeConditions } : {};

  const id = toObjectId(value);
  if (id) {
    const doc = await Subgroup.findById(id).lean();
    if (!doc) return null;
    if (Object.keys(scope).length > 0) {
      const scopeOrConditions = (scope as { $or: Record<string, unknown>[] }).$or;
      const matchesScope = scopeOrConditions.some((condition) =>
        Object.entries(condition).every(([key, expected]) => {
          const actual = (doc as Record<string, unknown>)[key];
          const actualId = toObjectId(actual);
          const expectedId = toObjectId(expected);
          if (actualId && expectedId) return actualId.equals(expectedId);
          return actual === expected;
        })
      );
      if (!matchesScope) return null;
    }
    return {
      id: toObjectId(doc._id),
      nameUA: doc.nameUA || '',
      nameRU: doc.nameRU || '',
      doc
    };
  }

  if (!value.trim()) return null;
  const and: Record<string, unknown>[] = [idOrNameFilter(value)];
  if (Object.keys(scope).length > 0) and.push(scope);
  const doc = await Subgroup.findOne({ $and: and }).lean();
  if (!doc) return null;
  return {
    id: toObjectId(doc._id),
    nameUA: doc.nameUA || '',
    nameRU: doc.nameRU || '',
    doc
  };
}

export async function resolvePartComponentRef(
  value: string | null | undefined,
  subgroup?: { id?: Types.ObjectId | null; nameUA?: string | null } | null,
  group?: { id?: Types.ObjectId | null; nameUA?: string | null } | null
): Promise<ResolvedRef | null> {
  if (!value) return null;
  const subgroupId = subgroup?.id ?? null;
  const subgroupName = subgroup?.nameUA ?? null;
  const groupId = group?.id ?? null;
  const groupName = group?.nameUA ?? null;

  const id = toObjectId(value);
  if (id) {
    const doc = await PartComponent.findById(id).lean();
    if (!doc) return null;
    const docSubgroupId = toObjectId(doc.subgroupId);
    const docGroupId = toObjectId(doc.groupId);
    if (subgroupId && docSubgroupId && !docSubgroupId.equals(subgroupId)) return null;
    if (groupId && docGroupId && !docGroupId.equals(groupId)) return null;
    if (!docSubgroupId && subgroupName && doc.subgroup !== subgroupName) return null;
    if (!docGroupId && groupName && doc.group !== groupName) return null;
    return {
      id: toObjectId(doc._id),
      nameUA: doc.nameUA || '',
      nameRU: doc.nameRU || '',
      doc
    };
  }

  if (!value.trim()) return null;

  const and: Record<string, unknown>[] = [idOrNameFilter(value)];
  const subgroupScope = scopeOr('subgroupId', subgroupId, 'subgroup', subgroupName);
  const groupScope = scopeOr('groupId', groupId, 'group', groupName);
  if (Object.keys(subgroupScope).length > 0) and.push(subgroupScope);
  if (Object.keys(groupScope).length > 0) and.push(groupScope);

  const doc = await PartComponent.findOne({ $and: and }).lean();
  if (!doc) return null;
  return {
    id: toObjectId(doc._id),
    nameUA: doc.nameUA || '',
    nameRU: doc.nameRU || '',
    doc
  };
}

export async function resolvePartNameRef(
  value: string | null | undefined,
  component?: { id?: Types.ObjectId | null; nameUA?: string | null } | null,
  subgroup?: { id?: Types.ObjectId | null; nameUA?: string | null } | null,
  group?: { id?: Types.ObjectId | null; nameUA?: string | null } | null
): Promise<any | null> {
  if (!value) return null;
  const componentId = component?.id ?? null;
  const componentName = component?.nameUA ?? null;
  const subgroupId = subgroup?.id ?? null;
  const subgroupName = subgroup?.nameUA ?? null;
  const groupId = group?.id ?? null;
  const groupName = group?.nameUA ?? null;
  const id = toObjectId(value);

  const docMatchesScope = (doc: any) => {
    const docComponentId = toObjectId(doc.componentId);
    if (componentId && docComponentId && !docComponentId.equals(componentId)) return false;
    // Component level is optional in the directory: a part name without
    // componentId may still match any component within its subgroup.
    if (!docComponentId && componentName && doc.component && doc.component !== componentName) return false;

    const docSubgroupId = toObjectId(doc.subgroupId);
    if (subgroupId && docSubgroupId && !docSubgroupId.equals(subgroupId)) return false;
    if (!docSubgroupId && subgroupName && doc.category !== subgroupName) return false;

    const docGroupId = toObjectId(doc.groupId);
    if (groupId && docGroupId && !docGroupId.equals(groupId)) return false;
    if (!docGroupId && groupName && doc.group !== groupName) return false;

    return true;
  };

  if (id) {
    const doc = await PartNameDirectory.findById(id).lean();
    if (!doc || !docMatchesScope(doc)) return null;
    return doc;
  }

  if (!value.trim()) return null;

  const and: Record<string, unknown>[] = [
    {
      $or: [
        { nameUA: value },
        { nameRU: value },
        { alternativeNameUA: value },
        { alternativeNameRU: value }
      ]
    }
  ];
  // Component scope additionally allows part names without a component
  // (componentId: null), because that level is optional in the directory.
  const componentConditions: Record<string, unknown>[] = [
    { componentId: null, component: { $in: [null, ''] } }
  ];
  if (componentId) componentConditions.push({ componentId });
  if (componentName) componentConditions.push({ component: componentName });
  if (componentId || componentName) and.push({ $or: componentConditions });

  const subgroupScope = scopeOr('subgroupId', subgroupId, 'category', subgroupName);
  if (Object.keys(subgroupScope).length > 0) and.push(subgroupScope);
  const groupScope = scopeOr('groupId', groupId, 'group', groupName);
  if (Object.keys(groupScope).length > 0) and.push(groupScope);

  const candidates = await PartNameDirectory.find({ $and: and }).limit(2).lean();
  if (candidates.length !== 1) return null;
  return candidates[0];
}

export async function resolvePartNameById(id: string | Types.ObjectId | null | undefined): Promise<any | null> {
  const objectId = toObjectId(id);
  if (!objectId) return null;
  return PartNameDirectory.findById(objectId).lean();
}

export async function resolveHierarchyFromComponent(componentRef: ResolvedRef | null) {
  if (!componentRef?.id) {
    return {
      groupId: null as Types.ObjectId | null,
      subgroupId: null as Types.ObjectId | null,
      componentId: null as Types.ObjectId | null,
      group: '',
      subgroup: '',
      component: componentRef?.nameUA || ''
    };
  }

  const component = await PartComponent.findById(componentRef.id).lean();
  if (!component) {
    return {
      groupId: null,
      subgroupId: null,
      componentId: componentRef.id,
      group: '',
      subgroup: '',
      component: componentRef.nameUA || ''
    };
  }

  const subgroupId = toObjectId(component.subgroupId);
  const subgroup = subgroupId ? await Subgroup.findById(subgroupId).lean() : null;
  const groupId = toObjectId(component.groupId) ?? toObjectId(subgroup?.groupId);
  const group = groupId ? await Group.findById(groupId).lean() : null;

  return {
    groupId,
    subgroupId,
    componentId: componentRef.id,
    group: group?.nameUA || component.group || '',
    subgroup: subgroup?.nameUA || component.subgroup || '',
    component: component.nameUA || componentRef.nameUA || ''
  };
}

export async function applyHierarchyToSubgroup(body: Record<string, any>) {
  const groupRef = await resolveGroupRef(body.groupId || body.category || body.group);
  if (!groupRef) {
    return { ok: false as const, error: 'Group is required' };
  }

  body.groupId = groupRef.id;
  body.category = groupRef.nameUA;
  return { ok: true as const, group: groupRef };
}

export async function applyHierarchyToComponent(body: Record<string, any>) {
  let groupRef = await resolveGroupRef(body.groupId || body.group);
  const subgroupValue = body.subgroupId || body.subgroup;
  let subgroupRef = await resolveSubgroupRef(subgroupValue, groupRef);

  if (!subgroupRef && !groupRef) {
    const subgroupDoc = await Subgroup.findOne(idOrNameFilter(String(subgroupValue || ''))).lean();
    if (subgroupDoc) {
      subgroupRef = {
        id: toObjectId(subgroupDoc._id),
        nameUA: subgroupDoc.nameUA || '',
        nameRU: subgroupDoc.nameRU || '',
        doc: subgroupDoc
      };
      groupRef = await resolveGroupRef(
        toObjectId(subgroupDoc.groupId)?.toString() || subgroupDoc.category || ''
      );
    }
  }

  if (!groupRef && subgroupRef?.doc) {
    groupRef = await resolveGroupRef(
      toObjectId(subgroupRef.doc.groupId)?.toString() || subgroupRef.doc.category || ''
    );
  }

  if (!groupRef) return { ok: false as const, error: 'Group is required' };
  if (!subgroupRef) return { ok: false as const, error: 'Subgroup is required' };

  body.groupId = groupRef.id;
  body.subgroupId = subgroupRef.id;
  body.group = groupRef.nameUA;
  body.subgroup = subgroupRef.nameUA;

  return {
    ok: true as const,
    group: groupRef,
    subgroup: subgroupRef
  };
}

export async function applyHierarchyToPartName(body: Record<string, any>) {
  const groupRef = await resolveGroupRef(body.groupId || body.group);
  if (!groupRef) return { ok: false as const, error: 'Group is required' };

  const subgroupRef = await resolveSubgroupRef(body.subgroupId || body.category, {
    id: groupRef.id,
    nameUA: groupRef.nameUA
  });
  if (!subgroupRef) return { ok: false as const, error: 'Subgroup is required' };

  // Component level is optional in the directory — resolve it only when provided
  const componentValue = body.componentId || body.component;
  const componentRef = componentValue
    ? await resolvePartComponentRef(componentValue, {
        id: subgroupRef.id,
        nameUA: subgroupRef.nameUA
      }, {
        id: groupRef.id,
        nameUA: groupRef.nameUA
      })
    : null;
  if (componentValue && !componentRef) return { ok: false as const, error: 'Component is required' };

  body.groupId = groupRef.id;
  body.subgroupId = subgroupRef.id;
  body.componentId = componentRef?.id || null;
  body.group = groupRef.nameUA;
  body.category = subgroupRef.nameUA;
  body.component = componentRef?.nameUA || '';

  return {
    ok: true as const,
    group: groupRef,
    subgroup: subgroupRef,
    component: componentRef
  };
}

export async function applyPartNameToReference(partData: Record<string, any>) {
  let partName: any = null;

  const componentValue = partData.componentId || partData.component;
  const subgroupValue = partData.subgroupId || partData.category;
  const groupValue = partData.groupId || partData.group;

  const groupRef = await resolveGroupRef(groupValue);
  const subgroupRef = await resolveSubgroupRef(subgroupValue, groupRef);
  const componentRef = await resolvePartComponentRef(componentValue, subgroupRef, groupRef);

  // Неспівпадіння з довідниками: назва передана, але запис не знайдено.
  // Використовується імпортом як «запобіжник» — такі рядки пропускаються.
  const unresolved: string[] = [];
  if (groupValue && !groupRef) unresolved.push(`група "${groupValue}"`);
  if (subgroupValue && !subgroupRef) unresolved.push(`підгрупа "${subgroupValue}"`);
  if (componentValue && !componentRef) unresolved.push(`запчастина "${componentValue}"`);

  const partNameValue = partData.partNameId || partData.nameUA || partData.nameRU || partData.alternativeNameUA || partData.alternativeNameRU;
  partName = await resolvePartNameRef(partNameValue, componentRef, subgroupRef, groupRef);

  if (!partName && componentRef?.id) {
    partName = await resolvePartNameRef(partData.nameUA, componentRef, subgroupRef, groupRef);
  }

  // Якщо надіслана назва не збігається жодним полем знайденого запису
  // довідника — це вільний текст, а не вибір з довідника: не прив'язуємо
  // запис і не перезаписуємо назву канонічною з довідника.
  if (partName) {
    const norm = (v: any) => String(v || '').trim().toLowerCase();
    const submittedNameUA = norm(partData.nameUA);
    if (submittedNameUA) {
      const pnNames = [
        partName.nameUA,
        partName.nameRU,
        partName.alternativeNameUA,
        partName.alternativeNameRU
      ].map(norm);
      if (!pnNames.includes(submittedNameUA)) {
        partName = null;
      }
    }
  }

  if (!partName) {
    partData.partNameId = null;

    // Якщо є componentId — відновлюємо всю ієрархію з нього; інакше
    // прив'язуємося до вже резолвлених group/subgroup, щоб не втрачати
    // ID-зв'язки для записів з вільним текстом назви.
    const hierarchy = componentRef?.id
      ? await resolveHierarchyFromComponent(componentRef)
      : {
          groupId: groupRef?.id ?? null,
          subgroupId: subgroupRef?.id ?? null,
          componentId: null,
          group: groupRef?.nameUA || '',
          subgroup: subgroupRef?.nameUA || '',
          component: ''
        };

    partData.groupId = hierarchy.groupId;
    partData.subgroupId = hierarchy.subgroupId;
    // componentId — опціональний рівень: чіпаємо його лише коли клієнт його
    // передав (форма або новий формат CSV), інакше зберігаємо наявний зв'язок.
    if (componentRef?.id || partData.componentId !== undefined || partData.component !== undefined) {
      partData.componentId = hierarchy.componentId;
      partData.component = hierarchy.component || partData.component || '';
    }
    partData.group = hierarchy.group || partData.group || '';
    partData.category = hierarchy.subgroup || partData.category || '';
    return { ok: false as const, partName: null, hierarchy, unresolved };
  }

  partData.partNameId = toObjectId(partName._id);
  partData.nameUA = partName.nameUA || partData.nameUA || '';
  partData.alternativeNameUA = partName.alternativeNameUA || '';
  partData.nameRU = partName.nameRU || partData.nameRU || '';
  partData.alternativeNameRU = partName.alternativeNameRU || '';
  partData.mountingSide = partName.mountingSide || partData.mountingSide || '';
  partData.groupId = toObjectId(partName.groupId);
  partData.subgroupId = toObjectId(partName.subgroupId);
  partData.componentId = toObjectId(partName.componentId);
  partData.group = partName.group || '';
  partData.category = partName.category || '';
  partData.component = partName.component || '';

  return { ok: true as const, partName, hierarchy: null, unresolved };
}

export function getNameValues(doc: Record<string, any>) {
  return [
    doc.nameUA,
    doc.nameRU,
    doc.alternativeNameUA,
    doc.alternativeNameRU
  ].map((value) => String(value || '').trim()).filter(Boolean);
}

export function getDuplicateNameFields(doc: Record<string, any>) {
  // Дублікати шукаємо лише в межах однієї мови: значення в UA-полі може
  // legitimately збігатись зі значенням у RU-полі (інтернаціоналізми).
  const pairs: [string, string][] = [
    ['nameUA', 'alternativeNameUA'],
    ['nameRU', 'alternativeNameRU']
  ];
  const duplicates = new Set<string>();
  for (const [primary, alternative] of pairs) {
    const primaryValue = String(doc[primary] || '').trim();
    const alternativeValue = String(doc[alternative] || '').trim();
    if (primaryValue && alternativeValue && primaryValue === alternativeValue) {
      duplicates.add(alternative);
    }
  }
  return Array.from(duplicates);
}

export async function assertPartNameUnique(
  values: Record<string, any>,
  excludeId?: string | Types.ObjectId | null
) {
  // Унікальність вимагаємо лише для основних назв (nameUA/nameRU).
  // Альтернативні назви — це аліаси для пошуку та можуть legitimately
  // повторюватись між різними записами (напр. спільні для лівої/правої версії).
  const nameFields = ['nameUA', 'nameRU'] as const;
  const names = nameFields
    .map((field) => String(values[field] || '').trim())
    .filter(Boolean);
  if (names.length === 0) return { ok: true as const };

  const filter: Record<string, any> = {
    $or: names.map((name) => ({
      $or: nameFields.map((field) => ({ [field]: name }))
    }))
  };

  // Uniqueness scope — the deepest hierarchy level available, ID preferred
  // over legacy text cache. Component-less names are scoped by subgroup/group.
  const pickScope = (id: Types.ObjectId | null, idField: string, text: any, textField: string) => {
    if (id) return { [idField]: id };
    const value = String(text || '').trim();
    return value ? { [textField]: value } : null;
  };

  const scope =
    pickScope(toObjectId(values.componentId), 'componentId', values.component, 'component') ??
    pickScope(toObjectId(values.subgroupId), 'subgroupId', values.category, 'category') ??
    pickScope(toObjectId(values.groupId), 'groupId', values.group, 'group');

  if (scope) Object.assign(filter, scope);

  if (excludeId) {
    const objectId = toObjectId(excludeId);
    if (objectId) filter._id = { $ne: objectId };
  }

  const existing = await PartNameDirectory.findOne(filter).select('nameUA nameRU alternativeNameUA alternativeNameRU componentId component').lean();
  if (existing) {
    // Знаходимо точне співпадіння, щоб у помилці було видно, яке поле дублюється
    let matchedValue = '';
    let matchedNewField = '';
    let matchedExistingField = '';
    for (const name of names) {
      for (const field of nameFields) {
        if (String((existing as Record<string, unknown>)[field] || '').trim() === name) {
          matchedValue = name;
          matchedNewField = nameFields.find((f) => String(values[f] || '').trim() === name) || '';
          matchedExistingField = field;
          break;
        }
      }
      if (matchedValue) break;
    }

    const existingLabel = existing.nameUA || existing.nameRU || existing.alternativeNameUA || existing.alternativeNameRU;
    const detail = matchedValue
      ? ` Значення "${matchedValue}" збігається: нове поле ${matchedNewField} ↔ наявне поле ${matchedExistingField} у запису "${existingLabel}".`
      : ` Наявний запис: "${existingLabel}".`;
    return {
      ok: false as const,
      error: `Назва вже використовується в цьому ж рівні класифікації: ${existingLabel}.${detail}`
    };
  }

  return { ok: true as const };
}

export async function assertScopedNameUnique(
  model: any,
  values: Record<string, any>,
  scope: { idField: string; id?: Types.ObjectId | null; nameField?: string; name?: string | null },
  excludeId?: string | Types.ObjectId | null
) {
  const nameUA = String(values.nameUA || '').trim();
  const nameRU = String(values.nameRU || '').trim();
  const conditions: Record<string, unknown>[] = [];

  const baseScope: Record<string, unknown> = {};
  if (scope.id) baseScope[scope.idField] = scope.id;
  else if (scope.nameField && scope.name) baseScope[scope.nameField] = scope.name;

  if (nameUA) conditions.push({ nameUA });
  if (nameRU) conditions.push({ nameRU });
  if (conditions.length === 0) return { ok: true as const };

  const filter: Record<string, any> = {
    $or: conditions.map((condition) => ({ ...baseScope, ...condition }))
  };

  const objectId = toObjectId(excludeId);
  if (objectId) filter._id = { $ne: objectId };

  const existing = await model.findOne(filter).select('nameUA nameRU').lean();
  if (existing) {
    return {
      ok: false as const,
      error: `Назва вже існує в цьому ж рівні класифікації: ${existing.nameUA || existing.nameRU}`
    };
  }

  return { ok: true as const };
}

export function partNameUsageFilter(partNameId: Types.ObjectId, partName: any) {
  const or: Record<string, unknown>[] = [{ partNameId }];

  const componentId = toObjectId(partName?.componentId);
  const componentName = partName?.component;
  const names = getNameValues(partName || {});

  if (names.length > 0) {
    const nameOr = names.map((name) => ({
      $or: [
        { nameUA: name },
        { nameRU: name },
        { alternativeNameUA: name },
        { alternativeNameRU: name }
      ]
    }));

    // Legacy-збіг обмежуємо повною ієрархією, бо назви можуть повторюватись
    const scopeAnd: Record<string, unknown>[] = [];
    const componentScope: Record<string, unknown>[] = [];
    if (componentId) componentScope.push({ componentId });
    if (componentName) componentScope.push({ component: componentName });
    if (componentScope.length > 0) scopeAnd.push({ $or: componentScope });

    const subgroupScope: Record<string, unknown>[] = [];
    const subgroupId = toObjectId(partName?.subgroupId);
    if (subgroupId) subgroupScope.push({ subgroupId });
    if (partName?.category) subgroupScope.push({ category: partName.category });
    if (subgroupScope.length > 0) scopeAnd.push({ $or: subgroupScope });

    const groupScope: Record<string, unknown>[] = [];
    const groupId = toObjectId(partName?.groupId);
    if (groupId) groupScope.push({ groupId });
    if (partName?.group) groupScope.push({ group: partName.group });
    if (groupScope.length > 0) scopeAnd.push({ $or: groupScope });

    if (scopeAnd.length > 0) {
      or.push({
        $and: [
          // Лінковані записи рахуються через partNameId; legacy-збіг за текстом
          // застосовуємо лише до записів без прив'язки, інакше однойменні
          // записи довідника "заблокують" одне одного.
          { partNameId: null },
          ...scopeAnd,
          { $or: nameOr }
        ]
      });
    }
  }

  return { $or: or };
}

export async function countPartReferencesForPartName(partNameId: Types.ObjectId, partName: any) {
  return PartReference.countDocuments(partNameUsageFilter(partNameId, partName));
}
