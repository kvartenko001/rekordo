-- Staff birthdays, shown on the home screen next to clients' birthdays. Safe to run more than once.
ALTER TABLE public.staff ADD COLUMN IF NOT EXISTS date_of_birth date;
