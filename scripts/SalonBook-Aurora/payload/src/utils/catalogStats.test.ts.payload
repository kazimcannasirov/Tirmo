import test from 'node:test';
import assert from 'node:assert/strict';
import { computeCatalogStats } from './catalogStats';
import type { SalonService, StaffMember } from '../types/salon';

test('catalog statistics count approved real salons, distinct cities and active offerings without mutating data', () => {
  const services = [{isActive:true},{isActive:false},{}] as SalonService[];
  const staff = [{isActive:true},{isActive:false}] as StaffMember[];
  const salon = {approvalStatus:'approved' as const,isDemo:false,city:'Bakı' as const,services,staff};
  const data = [salon,{...salon},{...salon,city:'Gəncə' as const},{...salon,isDemo:true},{...salon,approvalStatus:'pending' as const}];
  const before=JSON.stringify(data);
  assert.deepEqual(computeCatalogStats(data),{salons:3,cities:2,services:6,staff:3});
  assert.deepEqual(computeCatalogStats([]),{salons:0,cities:0,services:0,staff:0});
  assert.equal(JSON.stringify(data),before);
});
