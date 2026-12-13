# Cashflow Nudge Companion

Collections and invoice follow-up. The agent reads unpaid invoices, sends reminders, answers questions, and updates the accounting system. Businesses pay for this because it brings in cash. can you build this hole system for me with homepage working and dashboard and what all need?How you get the invoice data

You don't need to connect to everything. Start simple and add more later.

CSV or Excel upload (start here). The customer exports unpaid invoices from their accounting software and uploads the file. This works on day one with no integration, and you can sell to your first customers this way.Data: invoices, customers, contacts, payments, and message history

Agent rules: when to remind, what tone to use, when to stop, and when to hand over to a human

Sending channels: email first (set up SPF and DKIM so you don't land in spam), then WhatsApp or SMS

Reply handling: the agent reads replies and sorts them into "paid", "dispute", "need more time", or "wrong person"

Payment link: paddle

Approval queue: a human approves risky messages at first

Write-back: the agent marks invoices paid and adds notes in the accounting system

Dashboard: overdue total, cash recovered, reminders sent, replies, and disputes

Security: login, encrypted access tokens, logs of every agent action, and limits on what the agent can do

Billing: a monthly fee, or a percentage of money recovered

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/39ffbe44-6a2a-4b09-8d2d-f2397a7ef304).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
