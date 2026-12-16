-- Rocky's plan now has touches every day plus Fast Feet (Mon), baseball (Tue, Thu) and Strong Body (Sat).
update wos_training_plans set days = array[1,2,4,6]::smallint[]
where active and program_key = 'rocky-all-sport'
  and person_id in (select id from wos_people where slug = 'rocky');
