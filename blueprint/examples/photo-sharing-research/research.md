<!-- blueprint:research dossier -->
# Photo uploads at Example Photos: research dossier

- **Researched:** 2026-12-11
- **Question:** How does an uploaded photo become a thumbnail, and why is it built that way?
- **Scope:** upload and thumbnail processing. Out of scope: feeds, search, sharing.
- **Audience:** engineers new to the area
- **Era:** the design as of 2024, from S1 and S3. S2 describes the 2019 design.

Example Photos is made up, and so are the sources: this file shows the format.

## Sources

| id | title | publisher | date | tier | url |
|---|---|---|---|---|---|
| S1 | How uploads work | Example Photos Engineering | 2024-03 | 1 | https://engineering.example.com/uploads |
| S2 | Scaling thumbnails (talk) | ExampleConf, by an Example Photos engineer | 2019-06 | 1 | https://exampleconf.example.org/talks/42 |
| S3 | Example Photos rebuilds its media pipeline | Example Tech News | 2024-05 | 2 | https://news.example.net/media-pipeline |
| S4 | Upload API reference | Example Photos Docs | 2025-01 | 1 | https://docs.example.com/api/uploads |
| S5 | Incident: delayed thumbnails | Example Photos Status | 2024-08-14 | 1 | https://status.example.com/incidents/118 |

## Components

- C1 [V] The upload API hands the app a signed URL, and the app sends the photo straight to object storage, not through the API. (S1, S4)
- C2 [V] As of 2019, thumbnails were made by a pool of workers that read upload events from a queue. (S2)
- C3 [V] Object storage emits an event when an upload completes, and that event starts processing. (S1, S3)
- C4 [V] Processed images are served through a CDN. (S1)
- C5 [I] Workers still make the thumbnails today. (from C2, S1: S1 still says "the thumbnail workers" in 2024 but doesn't describe them)

## Data

- C6 [V] Each photo has a row with a status that goes from pending to ready, or to failed after processing gives up. (S1, S4)
- C7 [V] The original is kept; the thumbnails are stored beside it in three sizes. (S1)

## Decisions

- C8 [V] Uploads bypass the API so that large photos don't tie up API servers; the cost is that the API can't inspect the bytes before they are stored. (S1, S3)
- C9 [V] Thumbnails are made after upload rather than during it, so uploads stay fast when processing is slow; the cost is that a new photo stays pending until processing catches up. (S1, S5)

## Failures

- C10 [V] When thumbnail processing fell behind in August 2024, new photos stayed pending for up to 40 minutes; existing photos were not affected. Capacity was added; the report doesn't say how much. (S5)
- C11 [V] A photo that fails processing three times is marked failed and the app offers to retry the upload. (S4)

## Numbers

- C12 [V] An upload URL is valid for 15 minutes. (S4)
- C13 [V] Over 50 million photos were uploaded a day in 2024. (S3, S1)

## Flows

### F1 Upload a photo
1. The app asks the upload API for a signed upload URL; the photo row starts as pending. (C1, C6, C12)
2. The app sends the photo straight to object storage. (C1, C8)
3. Object storage emits an upload event. (C3)
4. A thumbnail worker makes three sizes and stores them beside the original. (C5, C7)
5. The photo becomes ready and is served through the CDN. (C6, C4)

### F2 Processing fails
1. A worker fails to process a photo three times. (C11, C5)
2. The photo is marked failed, and the app offers to retry the upload. (C11, C6)

## Conflicts

- S2 (2019) says thumbnails are made during the upload request; S1 (2024) says they are made after it. The dossier follows S1, the newer primary source.

## Gaps

- G1 [?] Which queue technology carries the upload events, and whether it is the 2019 queue. Searched: the engineering blog, the 2019 talk, the API docs, the status history. None names it.
- G2 [?] How many workers run, and how they scale. Searched: the blog, S3's interview, the status incident. S5 says capacity was added but not how much.
