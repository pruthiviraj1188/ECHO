# Project Alpha — Technical Architecture & Incident Report
FICTIONAL DEMONSTRATION DATA

**Project:** Project Alpha  
**Date:** 2025-11-14  
**Author:** Priya Nair, Staff Backend Engineer  

## System Architecture
Project Alpha uses Database A (PostgreSQL 15 primary cluster) for all transactional billing and session state.

## Key Architectural Decision
We decided to retain synchronous request-level database transactions in Project Alpha rather than introducing an async message queue in Q4. The rationale was to minimize operational complexity for a 4-person backend team while transaction volume remained under 300 req/s.

## Connection-Pool Exhaustion Problem
During the November 2025 load spike, Project Alpha experienced severe **database connection-pool exhaustion** under peak traffic. Symptoms included 504 gateway timeouts, `remaining connection slots are reserved` errors, and stalled worker threads.

## Root Cause & Resolution
Root cause: Each application worker opened 25 direct connections without a shared pooler, exhausting Database A's 200-connection limit during autoscaling.
Resolution: We deployed PgBouncer in transaction pooling mode in front of Database A, reduced per-worker pool size to 8, and set a 5-second idle-in-transaction timeout. After this change, connection-pool timeouts dropped to zero.
