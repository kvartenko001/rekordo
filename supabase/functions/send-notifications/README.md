# send-notifications

Emails due client messages (reminder the day before, car ready, booking confirmed…) through
[Resend](https://resend.com). Messages for clients without an email stay in the CRM under
**Client messages**, where the team sends them in one tap via WhatsApp or SMS.

## Switch on

1. Resend: add and verify your domain, create an API key.
2. Supabase → Edge Functions → deploy `send-notifications`, then add secrets:
   `RESEND_API_KEY`, `NOTIFY_FROM` (e.g. `Rekordo <messages@rekordo.app>`), `CRON_SECRET` (any long random string).
3. SQL editor (needs the `pg_cron` and `pg_net` extensions):

```sql
select cron.schedule('send-notifications', '*/5 * * * *', $$
  select net.http_post(
    url := 'https://<project-ref>.supabase.co/functions/v1/send-notifications',
    headers := jsonb_build_object('x-cron-secret', '<CRON_SECRET>', 'Content-Type', 'application/json'),
    body := '{}'::jsonb);
$$);
```

The studio name is used as the sender name; replies go to the studio owner's email.
