import logger from '../logger';
import prisma from '../lib/prisma';
import pipedriveClient from '../pipedrive/client';

type PipedriveOrganization = {
  id: number;
  name: string;
  owner_id?: number | { id?: number };
  add_time?: string;
  update_time?: string;
};

type PipedrivePerson = {
  id: number;
  name?: string;
  primary_email?: string;
  emails?: Array<{ value?: string }>;
  email?: string[];
  phone?: Array<{ value?: string }> | string[];
  org_id?: number | { value?: number } | { id?: number };
  org_name?: string;
  owner_id?: number | { id?: number };
  add_time?: string;
  update_time?: string;
};

type PipedriveDeal = {
  id: number;
  title: string;
  value?: number;
  currency?: string;
  status?: string;
  org_id?: number | { value?: number } | { id?: number };
  person_id?: number | { value?: number } | { id?: number };
  owner_id?: number | { id?: number };
  pipeline_id?: number;
  stage_id?: number;
  add_time?: string;
  update_time?: string;
};

export type SyncEntity = 'organizations' | 'contacts' | 'deals';

const parseMaybeId = (
  value?: number | { value?: number } | { id?: number },
): number | undefined => {
  if (value === null || value === undefined) return undefined;
  if (typeof value === 'number') return value;
  if ('id' in value && typeof value.id === 'number') return value.id;
  if ('value' in value && typeof value.value === 'number') return value.value;
  return undefined;
};

const toDate = (value?: string | null) =>
  value ? new Date(value) : null;

async function ensureOrganization(
  pipedriveId: number,
  fallbackName?: string,
) {
  const updateData = fallbackName ? { name: fallbackName } : {};
  return prisma.organization.upsert({
    where: { pipedriveId },
    update: { ...updateData },
    create: {
      pipedriveId,
      name: fallbackName ?? `Org ${pipedriveId}`,
    },
  });
}

async function syncOrganizations() {
  const organizations =
    await pipedriveClient.getAll<PipedriveOrganization>('/organizations');

  for (const org of organizations) {
    await prisma.organization.upsert({
      where: { pipedriveId: org.id },
      update: {
        name: org.name,
        ownerId: parseMaybeId(org.owner_id) ?? null,
        addTime: toDate(org.add_time),
        updateTime: toDate(org.update_time),
      },
      create: {
        pipedriveId: org.id,
        name: org.name ?? `Org ${org.id}`,
        ownerId: parseMaybeId(org.owner_id) ?? null,
        addTime: toDate(org.add_time),
        updateTime: toDate(org.update_time),
      },
    });
  }

  logger.info({ count: organizations.length }, 'Organizations synced');
  return organizations.length;
}

async function syncContacts() {
  const contacts = await pipedriveClient.getAll<PipedrivePerson>('/persons');

  for (const person of contacts) {
    const orgId = parseMaybeId(person.org_id);
    if (orgId) {
      await ensureOrganization(orgId, person.org_name);
    }

    const emailCandidate =
    person.primary_email ||
    person.emails?.find((e) => e.value) ||
    (Array.isArray(person.email) ? person.email[0] : undefined);
  
  let email: string | undefined;
  
  if (typeof emailCandidate === "string") {
    email = emailCandidate;
  } else if (emailCandidate && typeof emailCandidate === "object" && "value" in emailCandidate) {
    email = emailCandidate.value;
  }
  

    const phoneCandidate = Array.isArray(person.phone)
      ? person.phone[0]
      : undefined;
    const phone =
      typeof phoneCandidate === 'string'
        ? phoneCandidate
        : phoneCandidate?.value;

    const baseUpdate = {
      name: person.name ?? `Person ${person.id}`,
      email: email ?? null,
      phone: phone ?? null,
      ownerId: parseMaybeId(person.owner_id) ?? null,
      addTime: toDate(person.add_time),
      updateTime: toDate(person.update_time),
    };

    const baseCreate = {
      pipedriveId: person.id,
      name: person.name ?? `Person ${person.id}`,
      email: email ?? null,
      phone: phone ?? null,
      ownerId: parseMaybeId(person.owner_id) ?? null,
      addTime: toDate(person.add_time),
      updateTime: toDate(person.update_time),
    };

    await prisma.contact.upsert({
      where: { pipedriveId: person.id },
      update: orgId
        ? { ...baseUpdate, organization: { connect: { pipedriveId: orgId } } }
        : { ...baseUpdate, organization: { disconnect: true } },
      create: orgId
        ? {
            ...baseCreate,
            organization: { connect: { pipedriveId: orgId } },
          }
        : { ...baseCreate },
    });
  }

  logger.info({ count: contacts.length }, 'Contacts synced');
  return contacts.length;
}

async function syncDeals() {
  const deals = await pipedriveClient.getAll<PipedriveDeal>('/deals', {
    status: 'all_not_deleted',
  });

  for (const deal of deals) {
    const orgId = parseMaybeId(deal.org_id);
    const personId = parseMaybeId(deal.person_id);

    if (orgId) {
      await ensureOrganization(orgId);
    }

    const baseUpdate = {
      title: deal.title,
      value: deal.value ?? null,
      currency: deal.currency ?? null,
      status: deal.status ?? null,
      ownerId: parseMaybeId(deal.owner_id) ?? null,
      pipelineId: deal.pipeline_id ?? null,
      stageId: deal.stage_id ?? null,
      addTime: toDate(deal.add_time),
      updateTime: toDate(deal.update_time),
    };

    const baseCreate = {
      pipedriveId: deal.id,
      title: deal.title,
      value: deal.value ?? null,
      currency: deal.currency ?? null,
      status: deal.status ?? null,
      ownerId: parseMaybeId(deal.owner_id) ?? null,
      pipelineId: deal.pipeline_id ?? null,
      stageId: deal.stage_id ?? null,
      addTime: toDate(deal.add_time),
      updateTime: toDate(deal.update_time),
    };

    await prisma.deal.upsert({
      where: { pipedriveId: deal.id },
      update: {
        ...baseUpdate,
        ...(orgId
          ? { organization: { connect: { pipedriveId: orgId } } }
          : { organization: { disconnect: true } }),
        ...(personId
          ? { contact: { connect: { pipedriveId: personId } } }
          : { contact: { disconnect: true } }),
      },
      create: {
        ...baseCreate,
        ...(orgId ? { organization: { connect: { pipedriveId: orgId } } } : {}),
        ...(personId
          ? { contact: { connect: { pipedriveId: personId } } }
          : {}),
      },
    });
  }

  logger.info({ count: deals.length }, 'Deals synced');
  return deals.length;
}

export async function syncEntities(entities: SyncEntity[]) {
  const result: Record<SyncEntity, number> = {
    organizations: 0,
    contacts: 0,
    deals: 0,
  };

  for (const entity of entities) {
    switch (entity) {
      case 'organizations':
        result.organizations = await syncOrganizations();
        break;
      case 'contacts':
        result.contacts = await syncContacts();
        break;
      case 'deals':
        result.deals = await syncDeals();
        break;
      default:
        logger.warn({ entity }, 'Unknown entity requested for sync');
    }
  }

  return result;
}

export async function syncAllDefault() {
  const order: SyncEntity[] = ['organizations', 'contacts', 'deals'];
  return syncEntities(order);
}

