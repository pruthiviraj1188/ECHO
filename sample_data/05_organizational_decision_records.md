# Organizational Decision Records (ADR-014)
FICTIONAL DEMONSTRATION DATA

**Project:** Project Alpha  
**Date:** 2026-06-18  
**Author:** Architecture Review Board  

## Decision: Migrate Project Alpha from Database A to Database B
As of June 2026, Project Alpha uses Database B (managed distributed SQL) instead of Database A.

## Rationale
Database A reached vertical scaling limits for multi-region analytics queries. Migrating Project Alpha to Database B provides horizontal read scaling and built-in regional failover without manual sharding.
