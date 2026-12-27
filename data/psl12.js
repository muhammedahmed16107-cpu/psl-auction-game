/* PSL 12 rules and franchise history. Edit this file when the PCB publishes updates. Money is in lakh (100 lakh = 1 crore).
   Checked 26 December 2026. "published" = reported as a PSL 12 rule. "assumed" = not published yet, so a game default. */
(function (PSL) {
  "use strict";
  PSL.PSL12 = {
    checked: "2026-12-26",
    rules: {
      purse: 4500,        // published: standard purse PKR 45 crore
      enhanced: 5050,     // published: 50.5 crore with a new or kept direct signing
      minSpend: 3650,     // published: 36.5 crore
      maxKept: 7,         // published: retentions including direct signings
      topTier: 420,       // assumed: "highest price tier" = 4.2 crore, the top PSL 11 base price
      directLimit: 1,     // one new marquee signing in Custom mode (real teams have announced up to 3 since the window reopened)
      squadMin: 16,       // assumed: PSL 11 figure
      squadMax: 20,       // assumed: PSL 11 figure
      overseasMax: 7      // assumed: PSL 11 figure
    },
    auctionDate: "23 January 2027", retentionDeadline: "13 January 2027",

    /* Announced PSL 12 direct signings and retentions. fee = published figure; null = not published, the game estimates it. */
    announced: {
      rp: [["matthew-short", 915, "signed"], ["riley-meredith", null, "signed"], ["david-warner", null, "signed"]],
      qg: [["lockie-ferguson", 763, "signed"], ["wanindu-hasaranga", null, "signed"], ["will-sutherland", null, "signed"]],
      iu: [["matt-henry", 707, "signed"], ["jonny-bairstow", null, "signed"], ["mark-chapman", null, "signed"]],
      lq: [["kamindu-mendis", 638, "signed"], ["sikandar-raza", null, "signed"], ["daryl-mitchell", null, "signed"]],
      kk: [["adil-rashid", 620, "signed"], ["pathum-nissanka", null, "signed"], ["liam-livingstone", null, "signed"], ["hasan-ali", 476, "retained"]],
      ms: [["lance-morris", 550, "signed"], ["jake-fraser-mcgurk", null, "signed"], ["steve-smith", null, "signed"], ["ashton-turner", 420, "retained"]],
      pz: [["aaron-hardie", 700, "signed"], ["kusal-mendis", null, "signed"], ["michael-bracewell", null, "signed"]],
      hk: [["mitchell-marsh", null, "signed"]]
    },

    /* PSL 11 (2026) squads with salary in lakh. A "d" marks that season's direct signing. Source: Wikipedia team season pages. */
    squads: {
      kk: "david-warner:790 aqib-ilyas:60 muhammad-waseem:110 saad-baig:60 azam-khan:325 johnson-charles:200 moeen-ali:644:d khushdil-shah:336 agha-salman:585 shahid-aziz:92.5 hasan-ali:476 abbas-afridi:308 mir-hamza:240 adam-zampa:450 hamza-sohail:60 khuzaima-tanveer:60 ihsanullah:105 rizwanullah:60",
      lq: "abdullah-shafique:220 mohammad-naeem:70 fakhar-zaman:795 asif-ali:60 tayyab-tahir:60 parvez-emon:60 mohammad-farooq:60 haseebullah-khan:110 rubin-hermann:60 sikandar-raza:280 dasun-shanaka:75 hussain-talat:77.5 gudakesh-motie:110 shaheen-shah-afridi:700 mustafizur-rahman:644:d haris-rauf:760 usama-mir:350 ubaid-shah:270",
      iu: "max-bryant:195 mark-chapman:700 sameer-minhas:190 haider-ali:150 shadab-khan:700 faheem-ashraf:850 dipendra-airee:60 devon-conway:630:d andries-gous:140 salman-irshad:120 mohammad-wasim-jr:410 mehran-mumtaz:120 mir-hamza-sajjad:70 sameen-gul:60 richard-gleeson:110 mohammad-hasnain:77.5 blessing-muzarabani:110",
      pz: "babar-azam:700 abdul-samad:280 james-vince:300 tanzid-hasan:110 mirza-tahir-baig:60 mohammad-haris:220 kusal-mendis:420 aaron-hardie:700:d michael-bracewell:420 iftikhar-ahmed:180 aamer-jamal:190 khalid-usman:60 sufiyan-muqeem:448 ali-raza:196 abdul-subhan:62.5 khurram-shahzad:270 nahid-rana:60 kashif-ali:60 shahnawaz-dahani:60 shoriful-islam:110",
      qg: "hasan-nawaz:392 shamyl-hussain:84 rilee-rossouw:555 bevon-jacobs:60 saud-shakeel:65 ben-mcdermott:110 khawaja-nafay:650 bismillah-khan:60 sam-harper:60 arafat-minhas:110 jahandad-khan:250 brett-hampton:60 tom-curran:420 usman-tariq:560 abrar-ahmed:700 spencer-johnson:560:d faisal-akram:125 waseem-akram-jr:60 khan-zeb:60",
      hk: "marnus-labuschagne:588 irfan-khan-niazi:290 shayan-jahangir:60 sharjeel-khan:60 saad-ali:60 tayyab-arif:60 kusal-perera:310 usman-khan:462 saim-ayub:1260 glenn-maxwell:234 maaz-sadaqat:350 hassan-khan:185 hammad-azam:60 rizwan-mehmood:60 ahmed-hussain:60 akif-javed:196 mohammad-ali:215 riley-meredith:420 hunain-shah:60 asif-mehmood:60 maheesh-theekshana:60",
      ms: "steve-smith:1400:d jahanzaib-sultan:60 sahibzada-farhan:570 ashton-turner:420 shan-masood:65 awais-zafar:60 lachlan-shaw:60 josh-philippe:230 mohammad-nawaz:616 saad-masood:84 delano-potgieter:60 mohammad-shehzad:60 salman-mirza:392 ahmed-daniyal:224 peter-siddle:250 tabraiz-shamsi:220 momin-qamar:107.5 arshad-iqbal:60",
      rp: "yasir-khan:60 abdullah-fazal:67.5 jake-fraser-mcgurk:0 mohammad-rizwan:560 sam-billings:308 daryl-mitchell:805 laurie-evans:110 asif-afridi:240 amad-butt:80 kamran-ghulam:65 dian-forrester:65 naseem-shah:865 mohammad-amir:540 rishad-hossain:300 zaman-khan:112 fawad-ali:60 mohammad-amir-khan:60 shahzaib-khan:60"
    },

    /* Squad members missing from the 180-player database, and big names whose PSL 12 availability is NOT confirmed.
       [id, name, country, role (B batter, W keeper, A all-rounder, P bowler), batting, bowling]. Ratings are game estimates. */
    extras: [
      ["aqib-ilyas","Aqib Ilyas","PAK","B",64,30],["muhammad-waseem","Muhammad Waseem","UAE","B",73,0],["shahid-aziz","Shahid Aziz","PAK","A",58,64],["hamza-sohail","Mohammad Hamza Sohail","PAK","P",15,60],["khuzaima-tanveer","Khuzaima Tanveer","UAE","P",30,62],["rizwanullah","Rizwanullah","PAK","P",12,60],
      ["parvez-emon","Parvez Hossain Emon","BAN","B",70,0],["mohammad-farooq","Mohammad Farooq","PAK","B",60,0],["rubin-hermann","Rubin Hermann","SA","W",68,0],["dasun-shanaka","Dasun Shanaka","SL","A",71,60],["gudakesh-motie","Gudakesh Motie","WI","P",40,76],
      ["max-bryant","Max Bryant","AUS","B",70,0],["dipendra-airee","Dipendra Singh Airee","NEP","A",72,60],["mir-hamza-sajjad","Mir Hamza Sajjad","PAK","P",12,62],["sameen-gul","Sameen Gul","PAK","P",15,64],["richard-gleeson","Richard Gleeson","ENG","P",10,74],["blessing-muzarabani","Blessing Muzarabani","ZIM","P",12,78],
      ["mirza-tahir-baig","Mirza Tahir Baig","PAK","B",62,0],["khalid-usman","Khalid Usman","PAK","A",55,66],["abdul-subhan","Abdul Subhan","PAK","P",15,62],["shoriful-islam","Shoriful Islam","BAN","P",15,76],
      ["bevon-jacobs","Bevon Jacobs","NZ","B",70,0],["brett-hampton","Brett Hampton","NZ","A",60,64],["spencer-johnson","Spencer Johnson","AUS","P",18,80],["waseem-akram-jr","Waseem Akram Jr","PAK","P",18,60],["khan-zeb","Khan Zeb","PAK","P",12,58],
      ["jahanzaib-sultan","Jahanzaib Sultan","PAK","B",60,0],["awais-zafar","Muhammad Awais Zafar","PAK","B",60,0],["lachlan-shaw","Lachlan Shaw","AUS","W",62,0],["josh-philippe","Josh Philippe","AUS","W",76,0],["delano-potgieter","Delano Potgieter","SA","A",62,62],["mohammad-shehzad","Mohammad Shehzad","PAK","A",58,58],["peter-siddle","Peter Siddle","AUS","P",30,70],["momin-qamar","Momin Qamar","PAK","P",12,66],
      ["shayan-jahangir","Shayan Jahangir","USA","B",64,0],["saad-ali","Saad Ali","USA","B",62,0],["tayyab-arif","Tayyab Arif","PAK","B",58,0],["hammad-azam","Hammad Azam","USA","A",62,56],["rizwan-mehmood","Rizwan Mehmood","PAK","A",55,55],["asif-mehmood","Asif Mehmood","PAK","P",12,58],
      ["abdullah-fazal","Abdullah Fazal","PAK","B",62,0],["dian-forrester","Dian Forrester","SA","A",64,60],["fawad-ali","Fawad Ali","PAK","P",15,62],["mohammad-amir-khan","Mohammad Amir Khan","PAK","P",12,60],
      ["glenn-maxwell","Glenn Maxwell","AUS","A",85,66],["jofra-archer","Jofra Archer","ENG","P",40,91],["andre-russell","Andre Russell","WI","A",85,74],["kane-williamson","Kane Williamson","NZ","B",83,20]
    ],
    stars: ["glenn-maxwell", "jofra-archer", "andre-russell", "kane-williamson"]
  };

  /* Expands the extras into full player records. */
  PSL.extraPlayers = () => PSL.PSL12.extras.map(([id, name, country, r, batting, bowling]) => ({
    id, name, country, role: { B: "Batter", W: "Wicketkeeper", A: "All-rounder", P: "Bowler" }[r], batting, bowling,
    bat: "Not recorded", bowl: bowling ? "Not recorded" : "None", status: PSL.PSL12.stars.includes(id) ? "unconfirmed" : "provisional",
    signedBy: null, recentFranchise: null, extra: true
  }));
})(globalThis.PSL = globalThis.PSL || {});
