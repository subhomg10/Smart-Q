# Queue visual options

SMART-Q keeps the two proposed queue visuals in separate places so they can be evaluated independently.

## 1. QueueLine — My Queues

Source idea supplied in the project notes:

```tsx
<QueueLine
  ticketNumber="SMC-024"
  peopleAhead={4}
  estimatedWaitMinutes={12}
  counterLabel="Counter 03"
  status="waiting"
/>
```

Implementation: `src/components/ui/queue-line.tsx`. It is rendered once for each active ticket in `src/features/citizen/pages/CitizenMyQueues.tsx`. The SMART-Q version is data-driven and also accepts an optional `position` prop. It shows the token, lifecycle status, people ahead, queue position, estimated wait and assigned counter. It is purely presentational; queue data still comes from the API adapter.

## 2. Supplied transparent WebM — individual ticket

Placement: `src/features/citizen/pages/CitizenTicket.tsx`, only while the ticket status is `WAITING`. It is intentionally separate from QueueLine.

The supplied `Waiting Queue.webm` asset is copied byte-for-byte to `public/animations/waiting-queue.webm` and rendered with a native `<video>` element. Its alpha transparency lets it sit naturally on the light ticket card. It is deliberately smaller than the previous illustration and has no external “view animation” link.

No external Lottie player, downloaded asset, or `.env.local` setting is required.

## Review decision

Keep both options while reviewing the user journey. QueueLine communicates actual queue state and should be retained if it is useful. The supplied WebM is decorative and can be removed without affecting queue behaviour if it feels unnecessary.
