// Player database.
// Line format: Name|Shirt No|Age|Role|Bat Hand|Bowl Style|OVR|BAT|BOWL|FIELD|T20 pos|ODI pos|Test pos
// Role: BAT, BAR (batting all-rounder), BWAR (bowling all-rounder), BOWL, WK
// Bowl style: RF RFM RM LF LFM LM OB LB SLA LWS ( - = does not bowl )
// Format position: 1-11 = batting position in that format's default XI, 0 = not in default XI
// All values are editable in-game (Teams > tap player) or replace via CSV/JSON import.

const RAW = {
AUS: { name: 'Australia', short: 'AUS', kit: ['#F5C400', '#00653A', '#F5C400'], cap: '#0B5B34', players: `
Usman Khawaja|1|39|BAT|L|RM|84|86|10|72|0|0|1
Jake Weatherald|14|32|BAT|L|LB|76|77|8|68|0|0|2
Marnus Labuschagne|33|32|BAT|R|LB|86|87|38|86|0|4|3
Steve Smith|49|37|BAT|R|LB|90|91|28|86|0|0|4
Travis Head|62|32|BAT|L|OB|89|89|42|78|1|1|5
Cameron Green|2|27|BAR|R|RFM|85|82|75|80|4|6|6
Alex Carey|4|35|WK|L|-|83|80|0|88|0|0|7
Pat Cummins|30|33|BOWL|R|RF|90|56|92|78|8|8|8
Mitchell Starc|56|36|BOWL|L|LF|88|52|90|76|0|9|9
Nathan Lyon|67|39|BOWL|R|OB|86|40|88|72|0|0|10
Josh Hazlewood|38|35|BOWL|L|RFM|89|30|91|74|11|11|11
Scott Boland|46|37|BOWL|R|RFM|82|30|84|70|0|0|0
Beau Webster|13|32|BAR|R|RM|78|76|68|78|0|0|0
Sam Konstas|6|21|BAT|R|RM|73|75|10|72|0|0|0
Mitchell Marsh|8|35|BAR|R|RM|84|83|65|78|2|2|0
Josh Inglis|48|31|WK|R|-|82|82|0|84|3|5|0
Glenn Maxwell|32|38|BAR|R|OB|83|83|68|88|5|0|0
Tim David|85|30|BAT|R|OB|80|81|22|78|6|0|0
Marcus Stoinis|17|37|BAR|R|RM|80|78|66|78|7|0|0
Matthew Short|24|31|BAR|R|OB|77|77|55|76|0|3|0
Cooper Connolly|23|23|BAR|L|SLA|75|73|63|82|0|7|0
Adam Zampa|88|34|BOWL|R|LB|86|35|87|70|10|10|0
Nathan Ellis|12|32|BOWL|R|RFM|80|30|81|74|9|0|0
Xavier Bartlett|57|28|BOWL|R|RFM|77|38|78|72|0|0|0
`},
IND: { name: 'India', short: 'IND', kit: ['#1C4FA0', '#FF8C1A', '#13336B'], cap: '#0E2E6E', players: `
Yashasvi Jaiswal|64|24|BAT|L|LB|87|88|15|80|0|0|1
KL Rahul|1|34|WK|R|-|85|85|0|82|0|5|2
Sai Sudharsan|22|25|BAT|L|LB|79|80|10|78|0|0|3
Shubman Gill|77|27|BAT|R|OB|89|89|8|80|2|2|4
Rishabh Pant|17|29|WK|L|-|87|86|0|84|0|0|5
Ravindra Jadeja|8|37|BWAR|L|SLA|87|78|85|92|0|0|6
Washington Sundar|5|27|BWAR|L|OB|80|72|78|80|0|0|7
Kuldeep Yadav|23|31|BOWL|L|LWS|86|35|88|72|0|8|8
Mohammed Siraj|73|32|BOWL|R|RFM|85|25|87|76|0|10|9
Jasprit Bumrah|93|32|BOWL|R|RF|94|30|96|72|11|11|10
Prasidh Krishna|24|30|BOWL|R|RF|79|20|81|72|0|0|11
Akash Deep|41|29|BOWL|R|RFM|78|32|80|70|0|0|0
Nitish Kumar Reddy|39|23|BAR|R|RM|76|74|64|78|0|0|0
Dhruv Jurel|21|25|WK|R|-|77|76|0|80|0|0|0
Rohit Sharma|45|39|BAT|R|OB|88|88|12|76|0|1|0
Virat Kohli|18|38|BAT|R|RM|91|92|10|86|0|3|0
Shreyas Iyer|41|31|BAT|R|LB|84|85|10|80|0|4|0
Hardik Pandya|33|33|BAR|R|RFM|86|82|78|84|7|6|0
Axar Patel|20|32|BWAR|L|SLA|84|72|82|84|8|7|0
Harshit Rana|15|24|BOWL|R|RFM|76|35|78|74|0|9|0
Abhishek Sharma|4|26|BAT|L|SLA|85|86|45|78|1|0|0
Suryakumar Yadav|63|36|BAT|R|OB|87|88|8|82|3|0|0
Tilak Varma|72|24|BAT|L|OB|83|83|35|82|4|0|0
Sanju Samson|9|32|WK|R|-|82|82|0|80|5|0|0
Shivam Dube|25|33|BAR|L|RM|80|80|55|74|6|0|0
Rinku Singh|35|29|BAT|L|OB|80|81|10|82|0|0|0
Arshdeep Singh|2|27|BOWL|L|LFM|86|25|87|76|9|0|0
Varun Chakaravarthy|29|35|BOWL|R|LB|85|15|87|68|10|0|0
`},
ENG: { name: 'England', short: 'ENG', kit: ['#1B2A6B', '#D0103A', '#8DC8F0'], cap: '#0E1A45', players: `
Zak Crawley|6|28|BAT|R|RM|80|81|8|80|0|0|1
Ben Duckett|17|32|BAT|L|OB|85|86|8|80|0|1|2
Ollie Pope|80|28|BAT|R|-|81|82|0|86|0|0|3
Joe Root|66|35|BAT|R|OB|92|93|45|86|0|3|4
Harry Brook|88|27|BAT|R|RM|89|90|20|82|4|4|5
Ben Stokes|55|35|BAR|L|RFM|87|82|80|86|0|0|6
Jamie Smith|49|26|WK|R|-|83|82|0|84|0|2|7
Gus Atkinson|37|28|BOWL|R|RF|84|48|86|76|0|0|8
Brydon Carse|92|31|BOWL|R|RF|81|45|83|78|8|9|9
Jofra Archer|22|31|BOWL|R|RF|88|38|89|78|10|11|10
Shoaib Bashir|67|23|BOWL|R|OB|76|18|78|68|0|0|11
Mark Wood|33|36|BOWL|R|RF|84|30|86|72|11|0|0
Josh Tongue|48|29|BOWL|R|RFM|79|22|81|70|0|0|0
Jacob Bethell|51|23|BAR|L|SLA|80|80|60|82|3|6|0
Jos Buttler|63|36|WK|R|-|88|88|0|84|2|5|0
Phil Salt|61|30|WK|R|-|85|85|0|80|1|0|0
Will Jacks|85|28|BAR|R|OB|80|79|65|80|5|7|0
Sam Curran|58|28|BAR|L|LFM|81|74|77|82|6|0|0
Jamie Overton|75|32|BWAR|R|RF|79|68|78|80|7|8|0
Adil Rashid|95|38|BOWL|R|LB|85|40|87|72|9|10|0
`},
NZ: { name: 'New Zealand', short: 'NZ', kit: ['#111111', '#7FD1C7', '#2A2A2A'], cap: '#0A0A0A', players: `
Tom Latham|48|34|WK|L|-|84|85|0|86|0|5|1
Devon Conway|88|35|BAT|L|RM|84|85|8|80|0|0|2
Kane Williamson|22|36|BAT|R|OB|91|92|35|86|0|3|3
Rachin Ravindra|8|26|BAR|L|SLA|84|83|65|84|3|2|4
Daryl Mitchell|75|35|BAR|R|RM|86|86|50|82|5|4|5
Tom Blundell|66|36|WK|R|-|80|78|0|84|0|0|6
Glenn Phillips|23|29|BAR|R|OB|84|82|65|92|6|6|7
Mitchell Santner|74|34|BWAR|L|SLA|84|68|83|84|8|8|8
Matt Henry|21|34|BOWL|R|RFM|86|40|87|76|9|9|9
Kyle Jamieson|12|31|BOWL|R|RF|81|52|83|74|0|10|10
Will O'Rourke|29|25|BOWL|R|RF|79|15|81|70|0|11|11
Ajaz Patel|24|38|BOWL|L|SLA|76|25|78|68|0|0|0
Will Young|32|33|BAT|R|OB|80|81|10|80|0|1|0
Michael Bracewell|4|35|BAR|L|OB|80|75|72|80|7|7|0
Tim Seifert|43|32|WK|R|-|80|81|0|78|1|0|0
Finn Allen|16|27|BAT|R|-|80|81|0|78|2|0|0
Mark Chapman|80|32|BAT|L|SLA|79|80|25|78|4|0|0
Lockie Ferguson|69|35|BOWL|R|RF|84|25|86|74|10|0|0
Ish Sodhi|61|34|BOWL|R|LB|81|35|82|72|11|0|0
Jacob Duffy|25|32|BOWL|R|RFM|79|25|81|72|0|0|0
`},
SA: { name: 'South Africa', short: 'SA', kit: ['#00744A', '#FFC52E', '#0A4F33'], cap: '#06432A', players: `
Aiden Markram|4|32|BAT|R|OB|87|87|50|86|3|2|1
Ryan Rickelton|9|30|WK|L|-|81|82|0|80|0|0|2
Wiaan Mulder|35|28|BAR|R|RM|80|79|70|80|0|0|3
Temba Bavuma|11|36|BAT|R|RM|83|84|8|82|0|3|4
Tristan Stubbs|30|26|BAT|R|OB|81|82|30|84|5|6|5
David Bedingham|61|32|BAT|R|-|79|80|0|78|0|0|6
Kyle Verreynne|12|29|WK|R|-|79|78|0|84|0|0|7
Marco Jansen|70|26|BWAR|L|LF|86|72|86|80|7|7|8
Keshav Maharaj|16|36|BOWL|R|SLA|84|45|85|74|0|9|9
Kagiso Rabada|25|31|BOWL|L|RF|91|42|92|76|9|10|10
Lungi Ngidi|22|30|BOWL|R|RFM|83|20|84|72|11|11|11
Simon Harmer|5|37|BOWL|R|OB|79|40|81|74|0|0|0
Senuran Muthusamy|28|32|BWAR|L|SLA|76|65|74|76|0|0|0
Quinton de Kock|12|33|WK|L|-|87|87|0|84|1|1|0
Matthew Breetzke|89|27|BAT|R|-|80|81|0|78|0|4|0
Dewald Brevis|17|23|BAT|R|LB|81|82|25|80|4|5|0
Corbin Bosch|41|32|BWAR|R|RFM|78|62|77|76|0|8|0
Reeza Hendricks|50|37|BAT|R|-|79|80|0|76|2|0|0
David Miller|10|37|BAT|L|OB|84|85|8|84|6|0|0
George Linde|24|35|BWAR|L|SLA|78|66|77|78|8|0|0
Anrich Nortje|20|33|BOWL|R|RF|84|20|86|74|10|0|0
`},
WI: { name: 'West Indies', short: 'WI', kit: ['#7A0E35', '#FFC72C', '#5A0A27'], cap: '#5A0A27', players: `
Kraigg Brathwaite|75|33|BAT|R|OB|79|80|30|78|0|0|1
John Campbell|8|33|BAT|L|OB|76|77|20|76|0|0|2
Keacy Carty|36|29|BAT|R|-|78|79|0|78|0|3|3
Alick Athanaze|45|28|BAT|L|OB|77|78|25|76|0|0|4
Shai Hope|4|32|WK|R|-|86|86|0|82|3|4|5
Roston Chase|7|34|BAR|R|OB|80|76|74|80|0|6|6
Justin Greaves|6|32|BAR|R|RM|77|76|66|78|0|7|7
Alzarri Joseph|29|30|BOWL|R|RF|83|40|85|76|10|10|8
Jomel Warrican|14|34|BOWL|L|SLA|78|35|80|70|0|0|9
Jayden Seales|19|25|BOWL|R|RFM|82|20|84|72|0|11|10
Shamar Joseph|70|27|BOWL|R|RF|83|30|85|74|0|0|11
Kemar Roach|2|38|BOWL|R|RFM|79|30|81|70|0|0|0
Brandon King|53|31|BAT|R|-|81|82|0|78|1|1|0
Evin Lewis|17|34|BAT|L|-|80|81|0|74|2|2|0
Sherfane Rutherford|15|28|BAT|L|RM|80|81|35|80|5|5|0
Shimron Hetmyer|11|29|BAT|L|-|80|81|0|80|4|0|0
Rovman Powell|52|33|BAT|R|RM|79|80|35|80|6|0|0
Jason Holder|98|35|BWAR|R|RFM|82|72|81|84|7|0|0
Romario Shepherd|73|31|BWAR|R|RFM|78|68|76|78|8|8|0
Akeal Hosein|44|33|BOWL|L|SLA|81|40|83|76|9|0|0
Gudakesh Motie|48|31|BOWL|L|SLA|78|40|80|74|11|9|0
`},
PAK: { name: 'Pakistan', short: 'PAK', kit: ['#0B6B2E', '#9BE15D', '#064A1F'], cap: '#06401C', players: `
Abdullah Shafique|91|27|BAT|R|-|79|80|0|76|0|0|1
Shan Masood|94|37|BAT|L|RM|78|79|10|76|0|0|2
Babar Azam|56|32|BAT|R|OB|88|89|10|80|0|3|3
Saud Shakeel|7|31|BAT|L|SLA|81|82|20|76|0|0|4
Mohammad Rizwan|16|34|WK|R|-|85|84|0|82|0|4|5
Salman Ali Agha|11|33|BAR|R|OB|79|77|66|80|4|5|6
Sajid Khan|88|33|BOWL|R|OB|78|35|80|68|0|0|7
Noman Ali|3|40|BOWL|L|SLA|78|38|80|64|0|0|8
Shaheen Shah Afridi|10|26|BOWL|L|LF|88|35|89|74|9|8|9
Naseem Shah|71|23|BOWL|R|RF|84|35|86|72|0|9|10
Abrar Ahmed|40|28|BOWL|R|LB|81|15|83|66|11|11|11
Khurram Shahzad|98|27|BOWL|R|RFM|76|30|78|70|0|0|0
Imam-ul-Haq|5|31|BAT|L|-|79|80|0|74|0|0|0
Saim Ayub|39|24|BAR|L|OB|81|82|50|80|1|1|0
Fakhar Zaman|39|36|BAT|L|SLA|82|83|15|74|3|2|0
Faheem Ashraf|41|32|BWAR|L|RFM|76|66|74|78|7|6|0
Mohammad Nawaz|20|32|BWAR|L|SLA|78|66|77|80|8|7|0
Haris Rauf|97|32|BOWL|R|RF|82|20|83|72|10|10|0
Sahibzada Farhan|23|30|BAT|R|-|79|80|0|76|2|0|0
Hasan Nawaz|25|24|BAT|R|-|76|77|0|76|5|0|0
Mohammad Haris|21|25|WK|R|-|75|75|0|78|6|0|0
`},
SL: { name: 'Sri Lanka', short: 'SL', kit: ['#123C8C', '#F8C51C', '#0B2A66'], cap: '#0B2A66', players: `
Pathum Nissanka|7|28|BAT|R|-|85|86|0|80|1|1|1
Oshada Fernando|9|34|BAT|R|-|75|76|0|74|0|0|2
Dinesh Chandimal|56|36|BAT|R|-|79|80|0|76|0|0|3
Kamindu Mendis|10|28|BAR|L|OB|83|83|60|80|5|4|4
Dhananjaya de Silva|75|35|BAR|R|OB|80|78|68|80|0|0|5
Kusal Mendis|13|31|WK|R|-|83|83|0|80|2|3|6
Milan Rathnayake|21|30|BOWL|L|RFM|74|45|75|70|0|0|7
Prabath Jayasuriya|17|34|BOWL|L|SLA|81|25|83|68|0|0|8
Asitha Fernando|58|29|BOWL|R|RFM|79|20|81|72|0|10|9
Vishwa Fernando|38|35|BOWL|R|LFM|77|20|79|70|0|0|10
Lahiru Kumara|23|29|BOWL|L|RF|77|15|79|68|0|0|11
Avishka Fernando|4|28|BAT|R|-|79|80|0|76|0|2|0
Charith Asalanka|72|29|BAT|L|OB|82|82|40|80|4|5|0
Janith Liyanage|22|30|BAR|R|RM|76|75|60|76|0|6|0
Dunith Wellalage|99|23|BWAR|L|SLA|78|65|78|80|0|7|0
Wanindu Hasaranga|49|29|BWAR|R|LB|85|66|86|82|7|8|0
Maheesh Theekshana|61|26|BOWL|R|OB|83|35|84|74|8|9|0
Matheesha Pathirana|81|23|BOWL|R|RF|80|10|82|70|11|11|0
Kusal Perera|55|36|BAT|L|-|78|79|0|72|3|0|0
Dasun Shanaka|7|35|BAR|R|RM|76|75|62|78|6|0|0
Dushmantha Chameera|5|34|BOWL|R|RF|80|30|82|72|9|0|0
Nuwan Thushara|1|32|BOWL|R|RFM|78|15|80|70|10|0|0
`},
BAN: { name: 'Bangladesh', short: 'BAN', kit: ['#006A4E', '#E83A3F', '#004D38'], cap: '#004D38', players: `
Shadman Islam|21|31|BAT|L|-|75|76|0|74|0|0|1
Mahmudul Hasan Joy|37|26|BAT|R|-|74|75|0|74|0|0|2
Mominul Haque|9|35|BAT|L|SLA|77|78|25|74|0|0|3
Najmul Hossain Shanto|99|28|BAT|L|OB|79|80|25|76|0|3|4
Mushfiqur Rahim|15|39|BAT|R|-|80|81|0|80|0|0|5
Litton Das|16|32|WK|R|-|80|80|0|80|3|0|6
Mehidy Hasan Miraz|53|29|BWAR|R|OB|81|72|80|80|0|6|7
Taijul Islam|18|34|BOWL|L|SLA|80|30|82|70|0|0|8
Taskin Ahmed|3|31|BOWL|L|RF|81|25|82|72|10|9|9
Hasan Mahmud|25|26|BOWL|R|RFM|77|20|79|70|0|0|10
Nahid Rana|27|23|BOWL|R|RF|77|10|79|68|0|11|11
Tanzid Hasan|31|25|BAT|L|-|77|78|0|76|1|1|0
Soumya Sarkar|59|33|BAR|L|RM|75|75|50|76|0|2|0
Towhid Hridoy|71|26|BAT|R|-|79|80|0|78|4|4|0
Jaker Ali|8|28|WK|R|-|76|76|0|78|5|5|0
Rishad Hossain|60|24|BOWL|R|LB|78|45|79|74|8|7|0
Tanzim Hasan Sakib|19|23|BOWL|R|RFM|76|35|77|74|9|8|0
Mustafizur Rahman|90|31|BOWL|L|LFM|83|10|85|70|11|10|0
Parvez Hossain Emon|77|24|BAT|L|-|75|76|0|74|2|0|0
Shamim Hossain|7|26|BAT|L|OB|74|75|30|80|6|0|0
Mahedi Hasan|11|32|BWAR|R|OB|76|62|76|76|7|0|0
`},
AFG: { name: 'Afghanistan', short: 'AFG', kit: ['#1560BD', '#D32011', '#0D3F82'], cap: '#0D3F82', players: `
Rahmanullah Gurbaz|21|24|WK|R|-|82|83|0|78|1|1|2
Ibrahim Zadran|18|24|BAT|R|-|83|84|0|78|2|2|1
Sediqullah Atal|11|24|BAT|L|-|77|78|0|76|3|3|5
Rahmat Shah|8|33|BAT|R|LB|79|80|20|74|0|4|3
Hashmatullah Shahidi|50|31|BAT|L|-|80|81|0|76|0|5|4
Azmatullah Omarzai|26|26|BAR|R|RFM|82|78|78|78|5|6|6
Mohammad Nabi|7|41|BAR|R|OB|80|76|78|74|6|7|0
Gulbadin Naib|10|35|BAR|R|RM|75|72|66|74|7|0|7
Karim Janat|61|28|BAR|R|RM|74|73|60|74|4|0|0
Rashid Khan|19|28|BOWL|R|LB|91|62|94|82|8|8|8
Noor Ahmad|15|21|BOWL|R|LWS|82|25|84|72|9|10|9
AM Ghazanfar|4|20|BOWL|R|OB|80|25|82|70|0|9|11
Fazalhaq Farooqi|5|26|BOWL|R|LFM|81|15|83|70|11|11|10
Naveen-ul-Haq|78|27|BOWL|R|RFM|79|30|80|72|10|0|0
Mujeeb Ur Rahman|88|25|BOWL|R|OB|79|25|81|70|0|0|0
`},
IRE: { name: 'Ireland', short: 'IRE', kit: ['#169B62', '#FFFFFF', '#0E6B43'], cap: '#0E6B43', players: `
Paul Stirling|1|36|BAT|R|OB|80|81|45|74|1|1|3
Andrew Balbirnie|63|35|BAT|R|OB|78|79|15|76|0|2|2
Peter Moor|27|35|BAT|R|-|72|73|0|72|0|0|1
Harry Tector|72|27|BAT|R|OB|80|81|35|76|3|3|4
Lorcan Tucker|11|30|WK|R|-|77|77|0|80|4|4|5
Curtis Campher|39|27|BAR|R|RM|76|74|66|78|5|5|6
George Dockrell|50|34|BWAR|R|SLA|74|68|70|76|6|6|0
Andy McBrine|35|33|BWAR|L|OB|75|65|74|78|0|7|7
Mark Adair|32|30|BOWL|R|RFM|76|55|77|76|8|8|8
Matthew Humphreys|14|24|BOWL|R|SLA|70|30|72|70|0|0|9
Barry McCarthy|22|34|BOWL|R|RFM|74|35|75|72|9|9|10
Craig Young|3|36|BOWL|R|RFM|73|20|74|70|0|11|11
Josh Little|5|27|BOWL|R|LFM|79|20|80|72|10|10|0
Ross Adair|4|32|BAT|R|-|73|74|0|72|2|0|0
Gareth Delany|28|29|BAR|R|LB|72|70|62|74|7|0|0
Ben White|20|28|BOWL|R|LB|72|20|74|70|11|0|0
`},
ZIM: { name: 'Zimbabwe', short: 'ZIM', kit: ['#D40000', '#FCE300', '#9C0000'], cap: '#9C0000', players: `
Brian Bennett|4|23|BAR|R|OB|79|80|50|78|1|1|1
Ben Curran|57|30|BAT|L|-|72|73|0|72|0|0|2
Craig Ervine|2|41|BAT|L|-|76|77|0|74|0|3|3
Sean Williams|14|40|BAR|L|SLA|79|78|66|76|0|4|4
Sikandar Raza|24|40|BAR|R|OB|84|80|78|80|4|5|5
Wessly Madhevere|1|26|BAR|R|OB|74|73|55|76|3|6|6
Brendan Taylor|3|40|WK|R|-|77|78|0|76|0|0|7
Wellington Masakadza|17|33|BOWL|L|SLA|74|40|76|72|8|11|8
Richard Ngarava|7|28|BOWL|L|LFM|77|25|78|72|9|9|9
Blessing Muzarabani|11|30|BOWL|R|RF|80|20|81|70|10|10|10
Tanaka Chivanga|29|28|BOWL|R|RFM|71|20|72|70|0|0|11
Tadiwanashe Marumani|8|24|BAT|L|-|72|73|0|74|2|2|0
Clive Madande|30|26|WK|R|-|72|72|0|76|6|7|0
Ryan Burl|6|32|BAR|L|LB|75|73|65|76|5|8|0
Tony Munyonga|33|27|BAR|R|OB|71|70|50|74|7|0|0
Brad Evans|19|29|BOWL|R|RFM|73|35|74|72|11|0|0
`},
};

export const STYLE_NAMES = {
  RF: 'Right-arm fast', RFM: 'Right-arm fast-medium', RM: 'Right-arm medium',
  LF: 'Left-arm fast', LFM: 'Left-arm fast-medium', LM: 'Left-arm medium',
  OB: 'Right-arm off-break', LB: 'Right-arm leg-break', SLA: 'Slow left-arm orthodox',
  LWS: 'Left-arm wrist spin', '-': 'Does not bowl',
};
export const ROLE_NAMES = { BAT: 'Batter', BAR: 'Batting All-rounder', BWAR: 'Bowling All-rounder', BOWL: 'Bowler', WK: 'Wicket-keeper' };

export function styleHand(style) {
  if (!style || style === '-') return 'R';
  if (style === 'SLA' || style === 'LWS' || style[0] === 'L' && style !== 'LB') return 'L';
  return 'R';
}
export function isSpin(style) { return ['OB', 'LB', 'SLA', 'LWS'].includes(style); }
export function isPace(style) { return ['RF', 'RFM', 'RM', 'LF', 'LFM', 'LM'].includes(style); }

function parsePlayer(line, teamId, idx) {
  const f = line.split('|').map(s => s.trim());
  const style = f[5];
  return {
    id: teamId + '_' + idx,
    name: f[0], num: +f[1], age: +f[2], role: f[3], bat: f[4],
    style, bowlHand: styleHand(style),
    ovr: +f[6], batSkill: +f[7], bowlSkill: +f[8], field: +f[9],
    pos: { T20: +f[10], ODI: +f[11], TEST: +f[12] },
  };
}

export function buildDefaultTeams() {
  const teams = {};
  for (const [id, t] of Object.entries(RAW)) {
    const lines = t.players.trim().split('\n').filter(Boolean);
    teams[id] = {
      id, name: t.name, short: t.short, kit: t.kit, cap: t.cap,
      players: lines.map((l, i) => parsePlayer(l, id, i)),
    };
  }
  return teams;
}

export const CSV_HEADER = 'team,name,number,age,role,bat_hand,bowl_style,overall,batting,bowling,fielding,t20_pos,odi_pos,test_pos';
