import React from "react";
import { NextRequest, NextResponse } from 'next/server';
import connect from '../lib/mongodb';
import mongoose from 'mongoose';
import { verifyToken } from '../lib/auth';
import { getRolesFromPayload, isSuperadminRole } from '@/lib/user-roles';

export async function POST(req: NextRequest) {
  const body = await req.json();
  await connect();
  const db = mongoose.connection.db;
  if (!db) {
    return NextResponse.json({ ok: false, error: 'MongoDB connection error' }, { status: 500 });
  }
  const collection = db.collection('parse_cases');
  await collection.insertOne({
    ...body,
    template: Array.isArray(body.template) ? body.template : [],
    timestamp: new Date()
  });
  return NextResponse.json({ ok: true });
}

export async function GET(req: NextRequest) {
  // Перевірка JWT з cookie і ролі суперадміна
  const token = req.cookies.get('token')?.value;
  if (!token) {
    return NextResponse.json({ ok: false, error: 'Неавторизовано' }, { status: 401 });
  }
  const decoded = await verifyToken(token);
  if (!decoded || !isSuperadminRole(getRolesFromPayload(decoded))) {
    return NextResponse.json({ ok: false, error: 'Доступ заборонено' }, { status: 403 });
  }
  await connect();
  const db = mongoose.connection.db;
  if (!db) {
    return NextResponse.json({ ok: false, error: 'MongoDB connection error' }, { status: 500 });
  }
  const collection = db.collection('parse_cases');
  const cases = await collection.find({}).sort({ timestamp: -1 }).limit(500).toArray();
  return NextResponse.json({ ok: true, cases });
} 
