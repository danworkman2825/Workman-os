-- Seed the Workman family and starting responsibilities (from the summer list, ages updated).
-- PINs are set later by a parent in the app.
do $$
declare fam uuid; dan uuid; sensi uuid; leo uuid; rocky uuid; goldie uuid; rome uuid;
begin
  insert into families (name) values ('Workman') returning id into fam;
  insert into people (family_id, slug, display_name, initials, role, sort_order) values
    (fam,'dad','Dad','D','parent',1) returning id into dan;
  insert into people (family_id, slug, display_name, initials, role, sort_order) values
    (fam,'mom','Mom','M','parent',2) returning id into sensi;
  insert into people (family_id, slug, display_name, initials, role, sort_order) values
    (fam,'leo','Leo','L','teen',3) returning id into leo;
  insert into people (family_id, slug, display_name, initials, role, sort_order) values
    (fam,'rocky','Rocky','R','kid',4) returning id into rocky;
  insert into people (family_id, slug, display_name, initials, role, sort_order) values
    (fam,'goldie','Goldie','G','kid',5) returning id into goldie;
  insert into people (family_id, slug, display_name, initials, role, sort_order) values
    (fam,'rome','Rome','Ro','little',6) returning id into rome;
  insert into people (family_id, slug, display_name, initials, role, sort_order) values
    (fam,'kitchen','Kitchen','K','kitchen',99);

  insert into responsibilities (family_id, person_id, title, pillar, part, sort_order) values
    (fam,rome,'Get dressed + toss pull-up','character','morning',1),
    (fam,rome,'Feed Blue + Darla breakfast','legacy','morning',2),
    (fam,rome,'Brush teeth','vitality','morning',3),
    (fam,rome,'Tidy room and toys','character','evening',4),
    (fam,rome,'10 pushups','vitality','evening',5),
    (fam,rome,'10 squat jumps','vitality','evening',6),

    (fam,goldie,'Make bed','character','morning',1),
    (fam,goldie,'Unload top rack of dishwasher','legacy','morning',2),
    (fam,goldie,'Brush teeth','vitality','morning',3),
    (fam,goldie,'Tidy room','character','evening',4),
    (fam,goldie,'Pick up living room','legacy','evening',5),
    (fam,goldie,'20 min stretches + tumbling','vitality','evening',6),
    (fam,goldie,'20 pushups','vitality','evening',7),
    (fam,goldie,'20 squat jumps','vitality','evening',8),
    (fam,goldie,'Read 20 minutes','mind','evening',9),
    (fam,goldie,'Journal','soul','evening',10),

    (fam,rocky,'Make bed','character','morning',1),
    (fam,rocky,'Unload bottom rack of dishwasher','legacy','morning',2),
    (fam,rocky,'Clear top of stairs','legacy','morning',3),
    (fam,rocky,'Brush teeth','vitality','morning',4),
    (fam,rocky,'Tidy room','character','evening',5),
    (fam,rocky,'40 pushups','vitality','evening',6),
    (fam,rocky,'40 squat jumps','vitality','evening',7),
    (fam,rocky,'20 min soccer ball training','vitality','evening',8),
    (fam,rocky,'Read 20 minutes','mind','evening',9),
    (fam,rocky,'Journal','soul','evening',10),

    (fam,leo,'Load dishwasher','legacy','morning',1),
    (fam,leo,'Make money','character','morning',2),
    (fam,leo,'Tidy room','character','evening',3),
    (fam,leo,'Run 1+ mile','vitality','evening',4),
    (fam,leo,'50 pushups','vitality','evening',5),
    (fam,leo,'50 jump squats','vitality','evening',6),
    (fam,leo,'Journal','soul','evening',7);

  insert into responsibilities (family_id, person_id, title, pillar, part, weekday, sort_order) values
    (fam,rocky,'Pick up poop in the yard','legacy','weekly',6,20),
    (fam,leo,'Mow the lawn','legacy','weekly',6,20),
    (fam,goldie,'Take garbages out','legacy','weekly',1,20),
    (fam,rocky,'Clean bathroom mirrors, counter + sink','legacy','weekly',6,21),
    (fam,goldie,'Clean toilets','legacy','weekly',6,21),
    (fam,leo,'Clean basement bathroom','legacy','weekly',6,21);
end $$;
