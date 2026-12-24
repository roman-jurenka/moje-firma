-- Noční přesun na OneDrive 5× za noc (0:40–4:40 Praha, po max. 60 souborech) – kvůli záznamům s až 50 fotkami.
select cron.alter_job((select jobid from cron.job where jobname = 'onedrive-presun'), schedule := '40 23,0,1,2,3 * * *');
