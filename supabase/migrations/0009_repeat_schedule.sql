-- Keeps repeating tasks filled in for the next 60 days.
select cron.schedule('extend-task-series', '7 0 * * *', 'select private.extend_all_series()');
