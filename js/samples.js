(function (global) {
  'use strict';

  const SAMPLES = [
    {
      id: 'robotics-hackathon',
      name: 'Coding & Robotics Club',
      subtitle: 'Hackathon prep, venue switch & budget',
      platform: 'WhatsApp (Android)',
      raw: `12/14/2026, 09:00 - Messages and calls are end-to-end encrypted. No one outside of this chat, not even WhatsApp, can read or listen to them.
12/14/2026, 09:02 - Priya Nair: Hey everyone! Quick reminder — Winter Mini-Hackathon is officially locked for Saturday, Dec 19, starting at 9:30 AM.
12/14/2026, 09:04 - Rohan Mehta: Let's goooo 🔥
12/14/2026, 09:05 - Aarav Shah: Wait is it still in Lab B or did we move?
12/14/2026, 09:07 - Priya Nair: Good question — announcement: Lab B AC is under repair, so we are moving the venue to Innovation Hall Room 302. Please update all flyers and links!
12/14/2026, 09:09 - Maya Lin: Oh nice Room 302 has way more power strips anyway 🙌
12/14/2026, 09:10 - Kabir Das: +1 finally won't trip the breaker like last semester 😂
12/14/2026, 09:12 - Maya Lin: <Media omitted>
12/14/2026, 09:13 - Maya Lin: Drafted the new poster with Room 302. Thoughts before I send to print?
12/14/2026, 09:16 - Dev Patel: Looks super clean! Maybe bump the QR code size slightly so people can scan from the hallway.
12/14/2026, 09:18 - Priya Nair: Agreed, bigger QR code + add the Wi-Fi note on the back.
12/14/2026, 09:19 - Maya Lin: Got it, I'll update the poster and get 25 copies printed by Wednesday, Dec 16 at 5 PM.
12/14/2026, 09:21 - Sana Kapoor: Thanks Maya!
12/14/2026, 09:45 - Aarav Shah: Guys about food — should we order pizza from Joe's or do wraps from Campus Deli? Budget cap from student union is $280 for 40 people.
12/14/2026, 09:47 - Rohan Mehta: Joe's pizza gives the 20% club discount so we can get 14 large pies + drinks for ~$245
12/14/2026, 09:48 - Kabir Das: Pizza for sure, way easier for teams coding at tables
12/14/2026, 09:49 - Dev Patel: +1 pizza from Joe's
12/14/2026, 09:50 - Sana Kapoor: Agreed, let's also grab 3 veggie/gluten-free boxes for folks who need them.
12/14/2026, 09:52 - Priya Nair: Decision: we'll go with Joe's Pizza ($245 budget including drinks + 3 veggie/GF boxes). Rohan can you place the order on Friday morning?
12/14/2026, 09:53 - Rohan Mehta: On it! I'll call Joe's Friday Dec 18 at 11 AM and confirm delivery for 12:30 PM Saturday.
12/14/2026, 10:15 - Aarav Shah: POLL: Check-in desk shift (9:00 AM - 10:30 AM)
OPTION: Sana & Dev (6 votes)
OPTION: Kabir & Rohan (2 votes)
OPTION: Aarav & Maya (1 vote)
12/14/2026, 10:30 - Priya Nair: Also shared the final registration sheet here: https://docs.example.edu/winter-hack-2026
12/14/2026, 10:31 - Priya Nair: Everyone please share the form with 1st-year CS WhatsApp groups tonight. We still have 11 spots left before registration closes Thursday Dec 17 at 11:59 PM.
12/14/2026, 10:33 - Kabir Das: This message was deleted
12/14/2026, 11:02 - Dev Patel: Who's bringing the extra HDMI adapters and the club banner?
12/14/2026, 11:04 - Aarav Shah: I'll bring 4 USB-C to HDMI adapters and the rolling stand.
12/14/2026, 11:06 - Kabir Das: I've got the club banner and lanyards from the storage locker. I'll pick them up Friday afternoon.
12/14/2026, 11:10 - Sana Kapoor: Wait — do we have a confirmed third judge yet? Prof. Rao confirmed, Elena from TechSpark confirmed, still waiting on the alumni rep.
12/14/2026, 11:14 - Priya Nair: @Aarav could you follow up with Marcus today to confirm if he can judge from 4:00 PM to 5:30 PM?
12/14/2026, 11:15 - Aarav Shah: Will email Marcus right after lunch and update here.
12/14/2026, 11:20 - Maya Lin: Quick question: should we allow pre-trained API keys (like OpenAI/Gemini) in the hackathon rules or restrict teams to local/free tiers only?
12/14/2026, 11:22 - Dev Patel: Good point, let's discuss that on tonight's call or finalize before sending the rules doc.
12/14/2026, 11:25 - Priya Nair: Important: Volunteer briefing is Friday, Dec 18 at 6:00 PM on Google Meet: https://meet.google.com/abc-defg-hij
12/14/2026, 11:26 - Rohan Mehta: See you all Friday!
12/14/2026, 11:27 - Sana Kapoor: Can't wait! Also anyone have a spare power bank I can borrow for the check-in tablet?`
    },
    {
      id: 'hiking-club',
      name: 'Outdoor & Hiking Club',
      subtitle: 'Weekend trail vote, carpools & gear',
      platform: 'WhatsApp (iOS)',
      raw: `[12/15/2026, 18:10:02] Jordan Ellis: Welcome to the Winter Ridge Trip chat!
[12/15/2026, 18:11:15] ~Elena Park: Hey trail crew! Forecast looks crisp and sunny for Sunday Dec 20 (high 54°F, clear skies).
[12/15/2026, 18:12:40] Sam Ortiz: Let's decide between Pinecrest Loop (6.2 mi, moderate) and Cedar Falls Trail (4.0 mi, easy).
[12/15/2026, 18:13:05] Sam Ortiz: POLL: Sunday Dec 20 hike route
OPTION: Pinecrest Loop - 6.2 mi (7 votes)
OPTION: Cedar Falls - 4.0 mi (3 votes)
[12/15/2026, 18:15:22] Nia Brooks: Definitely Pinecrest! The overlook view is unreal in December.
[12/15/2026, 18:16:00] Ben Carter: +1 Pinecrest Loop
[12/15/2026, 18:16:45] Chloe Wu: Agreed, works for me too!
[12/15/2026, 18:18:10] Jordan Ellis: Settled then! We're doing Pinecrest Loop on Sunday, Dec 20. Meet at the North Campus Parking Lot at 7:15 AM sharp — cars roll out at 7:30 AM.
[12/15/2026, 18:20:33] Jordan Ellis: Here's the AllTrails map, please download it offline before Sunday: https://www.alltrails.com/trail/pinecrest-loop-demo
[12/15/2026, 18:24:11] Ben Carter: lol my boots are still muddy from November
[12/15/2026, 18:26:02] Sam Ortiz: Carpool check! I can drive 4 people in my Subaru.
[12/15/2026, 18:27:19] Elena Park: I can take 3 passengers in my Civic. Gas split is $6 per person.
[12/15/2026, 18:29:04] Jordan Ellis: Reminder: Please Venmo @Jordan-Hiking $6 by Saturday Dec 19 evening so drivers aren't chasing cash at the trailhead.
[12/15/2026, 18:31:40] Nia Brooks: I'll bring the club first-aid kit and two extra emergency blankets.
[12/15/2026, 18:33:12] Chloe Wu: Can someone bring extra water jugs or electrolyte packets?
[12/15/2026, 18:34:50] Sam Ortiz: I'll pick up two packs of electrolytes and a box of granola bars on Saturday.
[12/15/2026, 18:37:01] Ben Carter: Are trekking poles needed for the steep mile near the ridge?
[12/15/2026, 18:39:25] Elena Park: Helpful if it's frosty in the morning! Also layers — it gets windy at the summit.
[12/15/2026, 18:45:10] Jordan Ellis: Important safety note: No cotton hoodies, bring at least 2L of water, headlamp (sunset is 4:52 PM), and a warm jacket.
[12/15/2026, 18:48:00] Nia Brooks: Anyone know if the ranger station park pass is required on Sundays or is it free?
[12/15/2026, 18:50:12] Sam Ortiz: Good catch — @Ben could you call the ranger office tomorrow to verify the parking fee and gate opening time?
[12/15/2026, 18:51:44] Ben Carter: Sure, I'll call them tomorrow morning and drop the update here.
[12/15/2026, 18:55:20] Jordan Ellis: Backup plan: if rain probability jumps above 60% by Saturday 4 PM, we'll switch to the indoor climbing gym meetup at BoulderHaus.
[12/15/2026, 18:56:03] Chloe Wu: Love that backup plan!
[12/15/2026, 18:57:40] Nia Brooks: +1 agreed!`
    },
    {
      id: 'debate-gala',
      name: 'Debate & Literary Society',
      subtitle: 'Annual gala, ticket price & speakers',
      platform: 'Telegram / Discord',
      raw: `[2026-12-16 14:00] Farah Ali: Team, we have 10 days until our Annual Winter Gala & Showcase on Saturday, Dec 26 at Grand Terrace Hall.
[2026-12-16 14:03] Leo Vance: Announcement: Dr. Hannah Morales officially confirmed as our keynote speaker! She'll talk for 20 minutes at 7:00 PM.
[2026-12-16 14:05] Tara Singh: YESSS that's huge!!
[2026-12-16 14:06] Noah Kim: Massive win for the club 👏
[2026-12-16 14:09] Farah Ali: Now we need to lock ticket pricing today. Treasury estimates break-even is $12/ticket for 80 guests.
[2026-12-16 14:11] Omar Hassan: Should we do $10 early bird and $15 regular, or flat $12?
[2026-12-16 14:13] Tara Singh: Early bird $10 until Dec 21, then $15 at the door creates urgency.
[2026-12-16 14:14] Noah Kim: +1 early bird $10 / regular $15
[2026-12-16 14:15] Leo Vance: Agreed, also let's give paid club members a $3 discount code.
[2026-12-16 14:17] Farah Ali: Finalized: Tickets will be $10 early bird (until Dec 21) and $15 regular/door, with a $3 member discount code (GALA26).
[2026-12-16 14:20] Omar Hassan: I'll set up the Eventbrite page and send the link here before 8 PM tonight.
[2026-12-16 14:25] Tara Singh: Also remind everyone — what's our dress code this year? Black tie or semi-formal?
[2026-12-16 14:28] Leo Vance: Semi-formal is way more welcoming for students than black tie.
[2026-12-16 14:29] Noah Kim: Agreed, semi-formal definitely.
[2026-12-16 14:30] Farah Ali: Sounds good, we'll go with semi-formal.
[2026-12-16 14:36] Omar Hassan: Can @Tara draft the invitation copy and Instagram caption by Thursday Dec 17?
[2026-12-16 14:37] Tara Singh: On it! I'll draft both and drop the Google Doc link here tomorrow evening.
[2026-12-16 14:40] Noah Kim: I can handle AV, mics, and playlist setup at Grand Terrace Hall on Dec 26 starting at 5:00 PM.
[2026-12-16 14:44] Farah Ali: IMPORTANT: Dress rehearsal is mandatory for all performers on Tuesday, Dec 22 at 6:30 PM in Humanities Room 104.
[2026-12-16 14:48] Leo Vance: Shared the run-of-show spreadsheet here: https://docs.example.edu/gala-run-of-show
[2026-12-16 14:52] Tara Singh: Wait do we have vegan dessert options confirmed with the caterer yet?`
    },
    {
      id: 'football-club',
      name: 'Campus FC (Intramural)',
      subtitle: 'Tournament schedule, jerseys & fees',
      platform: 'WhatsApp (Android)',
      raw: `12/17/2026, 19:15 - Coach Marcus: Squad update! Spring Cup kickoff match is moved to Sunday, Jan 10 at 3:00 PM on West Turf Field 2 (NOT Field 1).
12/17/2026, 19:16 - Diego Alvarez: Copy that, Field 2!
12/17/2026, 19:18 - Liam O'Connor: Anyone bringing extra pinnies for training tomorrow?
12/17/2026, 19:20 - Raj Verma: I'll bring 12 pinnies and the pump for the match balls.
12/17/2026, 19:23 - Coach Marcus: Reminder: Training is Friday, Dec 18 at 6:00 PM sharp. Shin guards mandatory — no exceptions.
12/17/2026, 19:26 - Tomas Silva: Bro my jersey is ripped from last season, are we ordering new kits?
12/17/2026, 19:28 - Andre Grant: Yes! Vendor quoted $22 per jersey if we order 18+ units in Navy/Gold.
12/17/2026, 19:30 - Liam O'Connor: $22 is a steal. +1 for Navy/Gold
12/17/2026, 19:31 - Diego Alvarez: Agreed! Let's lock Navy/Gold.
12/17/2026, 19:32 - Raj Verma: +1
12/17/2026, 19:35 - Coach Marcus: Decided: Ordering 20 Navy/Gold kits at $22 each. Please submit your size and preferred number in this form by Monday, Dec 21: https://forms.example.edu/campus-fc-kits
12/17/2026, 19:37 - Andre Grant: I'll collect the $22 jersey fee and send the final spreadsheet to the vendor Tuesday morning.
12/17/2026, 19:40 - Tomas Silva: Also who is our vice-captain while Liam is away for the first two weeks?
12/17/2026, 19:44 - Diego Alvarez: I vote Raj! He's at every single session.
12/17/2026, 19:45 - Andre Grant: +1 Raj
12/17/2026, 19:47 - Coach Marcus: Unanimous — congrats Raj, you're acting vice-captain until Liam returns.
12/17/2026, 19:49 - Raj Verma: Appreciate it guys, won't let you down!
12/17/2026, 19:53 - Liam O'Connor: Do we need a backup goalkeeper for the tournament roster or is Tomas cleared to play?`
    }
  ];

  global.ThreadBriefSamples = SAMPLES;
})(window);
