import { Prisma } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import prisma from '../lib/prisma';

const router = Router();

const paginationSchema = z.object({
  limit: z.coerce.number().min(1).max(100).default(25),
  offset: z.coerce.number().min(0).default(0),
  sort: z.enum(['recent', 'name']).default('recent'),
});

router.get('/contacts', async (req, res, next) => {
  try {
    const base = paginationSchema.parse(req.query);
    const orgId = req.query.orgId
      ? z.coerce.number().parse(req.query.orgId)
      : undefined;
    const search = req.query.search
      ? z.string().min(1).parse(req.query.search)
      : undefined;

    const filters: Prisma.ContactWhereInput = {};
    if (orgId) {
      filters.organization = { pipedriveId: orgId };
    }
    if (search) {
      filters.name = { contains: search };
    }

    const contacts = await prisma.contact.findMany({
      where: filters,
      include: { organization: true },
      take: base.limit,
      skip: base.offset,
      orderBy:
        base.sort === 'name'
          ? { name: 'asc' }
          : { updateTime: 'desc' },
    });

    res.json({ data: contacts });
  } catch (err) {
    next(err);
  }
});

router.get('/organizations', async (req, res, next) => {
  try {
    const base = paginationSchema.parse(req.query);
    const search = req.query.search
      ? z.string().min(1).parse(req.query.search)
      : undefined;

    const where: Prisma.OrganizationWhereInput = {};
    if (search) {
      where.name = { contains: search };
    }

    const organizations = await prisma.organization.findMany({
      where,
      take: base.limit,
      skip: base.offset,
      orderBy:
        base.sort === 'name'
          ? { name: 'asc' }
          : { updateTime: 'desc' },
    });

    res.json({ data: organizations });
  } catch (err) {
    next(err);
  }
});

router.get('/deals', async (req, res, next) => {
  try {
    const base = paginationSchema.parse(req.query);
    const status = req.query.status
      ? z.string().parse(req.query.status)
      : undefined;
    const orgId = req.query.orgId
      ? z.coerce.number().parse(req.query.orgId)
      : undefined;
    const personId = req.query.personId
      ? z.coerce.number().parse(req.query.personId)
      : undefined;

    const dealWhere: Prisma.DealWhereInput = {};
    if (status) {
      dealWhere.status = status;
    }
    if (orgId) {
      dealWhere.organization = { pipedriveId: orgId };
    }
    if (personId) {
      dealWhere.contact = { pipedriveId: personId };
    }

    const deals = await prisma.deal.findMany({
      where: dealWhere,
      include: { organization: true, contact: true },
      take: base.limit,
      skip: base.offset,
      orderBy:
        base.sort === 'name'
          ? { title: 'asc' }
          : { updateTime: 'desc' },
    });

    res.json({ data: deals });
  } catch (err) {
    next(err);
  }
});

export default router;

