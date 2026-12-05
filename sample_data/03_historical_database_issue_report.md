# Historical Database Issue Post-Mortem
FICTIONAL DEMONSTRATION DATA

**Project:** Platform Core  
**Date:** 2025-12-03  
**Author:** Marcus Chen  

## Incident Summary
On December 2, 2025, checkout services experienced intermittent 30-second query stalls and connection timeouts under burst load.

## Root Cause
Unindexed foreign-key lookups combined with long-lived idle connections held open by background cron jobs saturated the connection pool.

## Resolution
1. Added composite indexes on `orders(customer_id, created_at)`.
2. Configured PgBouncer connection pooling with `pool_mode = transaction` and `max_client_conn = 500`.
3. Enforced statement timeouts of 10 seconds on all read queries.
