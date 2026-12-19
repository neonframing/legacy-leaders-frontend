-- Legacy Leaders — Clean Reset & Realistic Launch Demo Data
-- Run this in Supabase Dashboard -> SQL Editor:
--   1. Does NOT touch public.admins (all current admins are 100% preserved).
--   2. Does NOT delete any real Clerk user profiles (only removes placeholder 'seed_%' profiles).
--   3. Clears old dummy/test blog posts, comments, and class_updates (including old manual itinerary dates).
--   4. Repopulates realistic blog posts, comments, and Fellow/Mentor Program Items (no manual dates).

begin;

-- Ensure optional newer class_updates columns exist before inserting
alter table public.class_updates
  add column if not exists attachments jsonb not null default '[]'::jsonb;
alter table public.class_updates
  add column if not exists sort_order integer;

-- 1. Clear existing blog comments, blog posts, old seed profiles, and old class_updates (program items + manual dates)
delete from public.comments;
delete from public.posts;
delete from public.profiles
where clerk_user_id like 'seed_%'
  and clerk_user_id not in (select clerk_user_id from public.admins);
delete from public.class_updates;

-- 2. Insert realistic demo Fellow & Mentor profiles (never collides with real Clerk 'user_%' accounts)
insert into public.profiles (clerk_user_id, username, display_name, role, bio, avatar_url, socials)
values
  (
    'seed_jordan_vance',
    'jordan-vance',
    'Jordan Vance',
    'fellow',
    'Legacy Fellow & Commercial Banking Analyst in Chicago. Focused on financial literacy, first-generation wealth building, and neighborhood small-business growth.',
    'https://images.unsplash.com/photo-1531427186611-ecfd6d936c79?auto=format&fit=crop&w=400&q=80',
    '{"linkedin": "https://www.linkedin.com"}'::jsonb
  ),
  (
    'seed_camille_brooks',
    'camille-brooks',
    'Camille Brooks',
    'mentor',
    'VP of People & Culture and third-year Legacy Mentor. Passionate about helping emerging Chicago leaders negotiate their worth and lead with clarity.',
    'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=400&q=80',
    '{"linkedin": "https://www.linkedin.com"}'::jsonb
  ),
  (
    'seed_malik_robinson',
    'malik-robinson',
    'Malik Robinson',
    'fellow',
    'Civil Project Engineer & Legacy Fellow. Building city infrastructure by day and mentoring high school STEM students across Chicago on weekends.',
    'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=400&q=80',
    '{"linkedin": "https://www.linkedin.com"}'::jsonb
  ),
  (
    'seed_denise_carter',
    'denise-carter',
    'Denise Carter',
    'mentor',
    'Principal Consultant, nonprofit board member, and Legacy Leaders Mentor committed to turning professional networks into open doors.',
    'https://images.unsplash.com/photo-1580489944761-15a19d654956?auto=format&fit=crop&w=400&q=80',
    '{"linkedin": "https://www.linkedin.com"}'::jsonb
  )
on conflict (clerk_user_id) do update
set
  username = excluded.username,
  display_name = excluded.display_name,
  role = excluded.role,
  bio = excluded.bio,
  avatar_url = excluded.avatar_url,
  socials = excluded.socials;

-- 3. Insert realistic blog posts using authentic Legacy Leaders photos from /public
insert into public.posts (author_id, audience, title, slug, excerpt, content, cover_image_url, created_at)
values
  (
    (select id from public.profiles where clerk_user_id = 'seed_jordan_vance'),
    null,
    'Takeaways From Our Leadership Retreat: Leading Before You Have the Title',
    'leadership-retreat-leading-before-the-title',
    'Three mindset shifts from our cohort weekend on owning your voice, auditing your calendar, and building trust early in your career.',
    E'Walking into our cohort retreat, I assumed leadership development mostly meant preparing for a future management title five years down the road. By Saturday afternoon, that framing had completely flipped.\n\nOne exercise stuck with me in particular: putting last month''s calendar side by side with the three priorities I claimed mattered most to me this year. Seeing the gap on paper was humbling—and clarifying. You cannot build legacy on leftover time.\n\nThree takeaways I brought back to my desk on Monday:\n1. Raise your hand for the problem nobody else wants to organize, then communicate progress clearly.\n2. Ask for direct feedback right after a presentation while specifics are still fresh.\n3. Protect two hours every week for long-term skill and relationship building before reactive work fills the calendar.',
    '/Retreatimg.webp',
    now() - interval '16 days'
  ),
  (
    (select id from public.profiles where clerk_user_id = 'seed_camille_brooks'),
    null,
    'How We Structure Our Monthly 1-on-1s So Mentorship Leads to Real Momentum',
    'structuring-monthly-mentor-one-on-ones',
    'A simple 45-minute agenda any Fellow and Mentor pair can use to keep monthly check-ins focused, candid, and actionable.',
    E'Great mentorship rarely happens by accident. Early in my first year mentoring, it was easy for a 45-minute coffee to turn into a pleasant catch-up that ended without any clear next step.\n\nNow my Fellow and I use the same three-part rhythm every single month, and it has completely changed the depth of our conversations:\n\n• First 10 minutes — Whole-person check-in: Energy, life outside work, and one genuine win from the past month.\n• Middle 25 minutes — One real bottleneck: A promotion conversation, a tough team dynamic, a budget goal, or a business pitch we can work through concretely together.\n• Final 10 minutes — Two commitments: One action my Fellow owns before next month, and one introduction or resource I owe them within 48 hours.\n\nSending three short bullet points the night before makes those 45 minutes ten times more valuable for both sides.',
    '/DSC06539.webp',
    now() - interval '11 days'
  ),
  (
    (select id from public.profiles where clerk_user_id = 'seed_malik_robinson'),
    null,
    'Generational Wealth Starts With Systems, Not Just Salary',
    'generational-wealth-starts-with-systems',
    'What our cohort session on personal finance taught me about automating savings, investing early, and normalizing money conversations.',
    E'Growing up, hard work was talked about around the dinner table every day, while investing, tax-advantaged accounts, and equity were rarely discussed out loud. Our recent Legacy Fellows session on financial independence connected dots I wish I had understood in my first week after graduation.\n\nThe biggest shift for me was moving from willpower to automation: separating an emergency reserve into its own high-yield account, capturing my full employer retirement match first, and setting an automatic monthly index transfer the day after payday so wealth building happens before discretionary spending.\n\nJust as valuable has been having a cohort of peers ages 21 to 30 where talking candidly about credit, homeownership, and entrepreneurship feels normal rather than taboo.',
    '/IMG_1172.webp',
    now() - interval '7 days'
  ),
  (
    (select id from public.profiles where clerk_user_id = 'seed_denise_carter'),
    null,
    'Advising vs. Sponsoring: Opening Doors Across Chicago',
    'advising-vs-sponsoring-opening-doors',
    'Advice happens in private; sponsorship happens when you put your reputation behind an emerging leader in rooms they have not entered yet.',
    E'Mentors often default to giving advice—reviewing a resume, role-playing an interview, or sharing lessons from mistakes we made fifteen years ago. All of that matters, yet advice alone only takes an emerging leader partway.\n\nSponsorship is what happens when you bring a Fellow''s name up at a table they are not sitting at yet: inviting them to shadow a client briefing, introducing them to a civic board chair, or recommending them directly for a stretch project.\n\nIf you lead a team or business here in Chicago and want to partner with our cohorts—whether through mentorship, workshops, or hosting an intern—explore ways to connect on our [Get Involved page](https://mylegacyleaders.org/get-involved). One warm introduction can compress years of trial and error.',
    '/MGP06494.webp',
    now() - interval '4 days'
  ),
  (
    (select id from public.profiles where clerk_user_id = 'seed_jordan_vance'),
    null,
    'Sneaker Gala Reflections: What 15 Years of Community Impact Looks Like Up Close',
    'sneaker-gala-reflections-community-impact',
    'A night celebrating purpose, alumni stories, and the mentors and partners investing in Chicago''s next generation of leaders.',
    E'There is something energizing about walking into a gala room in sharp formalwear and favorite sneakers, surrounded by alumni, mentors, civic partners, and current Fellows who all care deeply about this city.\n\nHearing alumni from earlier cohorts share how a single mentor conversation or fellowship workshop altered the trajectory of their business or career reminded me that what we are building in our twenties compounds over decades.\n\nGrateful to everyone who showed up, sponsored a Fellow, or shared encouragement across tables all evening.',
    '/DSC06822.webp',
    now() - interval '2 days'
  ),
  (
    (select id from public.profiles where clerk_user_id = 'seed_malik_robinson'),
    null,
    'Three Follow-Up Habits That Turned Coffee Chats Into Real Relationships',
    'three-follow-up-habits-real-relationships',
    'Networking feels transactional until you treat follow-through as the real work.',
    E'Before joining [Legacy Leaders](https://mylegacyleaders.org/our-programs), I used to collect LinkedIn connections at events and never speak to half of those people again. My mentor challenged me to focus less on meeting twenty people in a room and more on how I follow through with two.\n\nHere are the three habits I stick to now:\n1. Send a specific thank-you note within 24 hours naming the exact insight from the conversation that stood out.\n2. Act on one piece of their advice within two weeks—and send a four-sentence update letting them know how it went.\n3. Look for small ways to add value back, even early in your career, whether sharing an article relevant to their project or volunteering at an initiative they support.\n\nPeople remember the person who actually acted on what they shared.',
    '/IMG_7588.webp',
    now() - interval '1 day'
  );

-- 4. Insert realistic community comments on several posts
insert into public.comments (post_id, author_id, content, created_at)
values
  (
    (select id from public.posts where slug = 'leadership-retreat-leading-before-the-title'),
    (select id from public.profiles where clerk_user_id = 'seed_camille_brooks'),
    'That calendar-vs-priorities audit gets every cohort—including the mentors! Loved watching your group lean into those discussions all weekend.',
    now() - interval '15 days'
  ),
  (
    (select id from public.posts where slug = 'structuring-monthly-mentor-one-on-ones'),
    (select id from public.profiles where clerk_user_id = 'seed_malik_robinson'),
    'Borrowing that 10 / 25 / 10 breakdown for my next check-in this month. Sending three bullets the night before makes such a difference.',
    now() - interval '10 days'
  ),
  (
    (select id from public.posts where slug = 'generational-wealth-starts-with-systems'),
    (select id from public.profiles where clerk_user_id = 'seed_denise_carter'),
    'Automating the transfer the day after payday is the single best habit you can build in your twenties. Great reflection, Malik.',
    now() - interval '6 days'
  ),
  (
    (select id from public.posts where slug = 'advising-vs-sponsoring-opening-doors'),
    (select id from public.profiles where clerk_user_id = 'seed_jordan_vance'),
    'That distinction between private advice and public sponsorship is huge. Thank you for modeling this for our cohort, Denise!',
    now() - interval '3 days'
  );

-- 5. Insert realistic Program Items for /fellows and /mentors (kind = 'update' ONLY; dates come live from Google Calendar)
insert into public.class_updates (audience, kind, title, content, event_date, attachments, sort_order, created_at)
values
  (
    'fellow',
    'update',
    'Welcome to the Cohort: Whole-Personal Leadership Overview',
    E'Welcome to the Legacy Fellows portal! Throughout this cohort cycle, our sessions focus on three core pillars: discovering personal purpose, building financial independence and career ownership, and expanding your leadership network across Chicago.\n\nFirst steps for every Fellow:\n• Click "Add to My Calendar" above so live session dates, workshops, and community service days sync straight to your phone.\n• Complete your Fellow bio and LinkedIn link on the Community Blog so mentors and guest speakers can connect with you.',
    null,
    '[]'::jsonb,
    0,
    now() - interval '10 days'
  ),
  (
    'fellow',
    'update',
    'Monthly 1-on-1 Mentor Session Prep Checklist',
    E'To get the most out of your monthly 45–60 minute mentor meeting, send your mentor a brief message 24 hours ahead of time covering three bullets:\n\n1. One recent win or milestone since your last conversation.\n2. One active career, business, or leadership challenge where you want honest perspective.\n3. Follow-through on the two action items you committed to last month.\n\nConsistency and follow-through are what turn mentorship into lifelong sponsorship.',
    null,
    '[]'::jsonb,
    1,
    now() - interval '7 days'
  ),
  (
    'fellow',
    'update',
    '90-Day Personal, Career & Financial Goals Framework',
    E'Ahead of our mid-cycle coaching check-ins, make sure you have documented one measurable 90-day target in each area:\n\n• Career / Business: A specific skill certification, pitch, promotion conversation, or client milestone.\n• Financial Independence: An automated savings/investing habit, debt-reduction target, or budget system.\n• Community & Well-Being: One consistent daily routine and one way you are pouring back into Chicago.',
    null,
    '[]'::jsonb,
    2,
    now() - interval '4 days'
  ),
  (
    'fellow',
    'update',
    'Session Attendance & Communication Guidelines',
    E'Showing up on time and prepared is part of how we honor our peers, mentors, and guest facilitators.\n\n• Dress code for in-person workshops is business casual unless noted otherwise on the calendar invite.\n• If work travel or an emergency conflicts with a scheduled session, notify the program leadership team at info@mylegacyleaders.org and your mentor at least 24 hours in advance.',
    null,
    '[]'::jsonb,
    3,
    now() - interval '1 day'
  ),
  (
    'mentor',
    'update',
    'Welcome Mentors: Cohort Cadence & Commitment Guide',
    E'Thank you for investing your leadership, candor, and network into this year''s Legacy Fellows. Use the "Add to My Calendar" button above to subscribe to all cohort gatherings and mentor roundtables.\n\nCore monthly rhythm:\n• One dedicated 45–60 minute 1-on-1 meeting with your matched Fellow (in person or virtual).\n• One brief mid-month text or voice check-in on their 30-day action commitment.\n• Attendance at scheduled Mentor Roundtables and joint cohort milestones.',
    null,
    '[]'::jsonb,
    0,
    now() - interval '10 days'
  ),
  (
    'mentor',
    'update',
    'First 90 Days Conversation Roadmap With Your Fellow',
    E'Use this three-month arc as a flexible starting point with your Fellow:\n\n• Month 1 — Story, Values & Vision: Learn their background, what drew them to Legacy Leaders, and what a breakthrough year looks like for them personally and professionally.\n• Month 2 — Career Ownership & Financial Baseline: Review their current role or venture, growth bottlenecks, and financial independence goals.\n• Month 3 — Network Mapping & Sponsorship: Identify two rooms, industry peers, or civic leaders in your network you can introduce them to this quarter.',
    null,
    '[]'::jsonb,
    1,
    now() - interval '6 days'
  ),
  (
    'mentor',
    'update',
    'Sharing Internships, Job Openings & Shadow Days With the Cohort',
    E'Many of our strongest Fellow breakthroughs start with a warm introduction or a half-day executive shadow opportunity.\n\nIf your company, board, or professional network has upcoming openings, speaking panels, or internship needs, share them with the program team at info@mylegacyleaders.org or submit an intern request at https://mylegacyleaders.org/get-involved#request-intern so we can circulate them across the cohort.',
    null,
    '[]'::jsonb,
    2,
    now() - interval '3 days'
  ),
  (
    'mentor',
    'update',
    'Mentor Roundtable & Program Team Support',
    E'Mentoring works best when mentors are supported too. Bring both wins and tough coaching questions to our Mentor Roundtables so you can swap perspective with fellow mentors.\n\nIf your Fellow experiences a major career transition, goes quiet for more than two weeks, or needs additional coaching resources, reach out directly to the Legacy Leaders team at info@mylegacyleaders.org.',
    null,
    '[]'::jsonb,
    3,
    now() - interval '1 day'
  );

commit;
