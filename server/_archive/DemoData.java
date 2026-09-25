package lgp.io;

import java.util.*;
import lgp.db.*;
import lgp.model.*;
import lgp.logic.LgpCore;
import lgp.logic.LgpExceptions;

public class DemoData {

	public static final String SEP = "\\|";

	public static final String[] BILL_ROWS = {		"EU/2026/0114|Charging Points Access Regulation|European Union|Committee stage|Committee on Transport and Tourism (paraphrased for class use)|05 Dec 2026, division open 20 minutes|20|Any forecourt with four or more pumps must also install at least two fast public chargers, and one of them has to take an ordinary contactless card so you do not need an account with that company. Fines are handled by national regulators and the whole thing is reviewed after two years.|This Regulation lays down obligations for the provision of publicly accessible charging points at refuelling stations, for payment means that do not require a pre-existing contractual relationship, and for proportionate penalties enforced by the national authority competent for energy infrastructure.|Access at refuelling sites~Operators running a forecourt with four or more refuelling pumps shall provide, by 1 January 2028, at least two publicly accessible charging points each of a rated power of not less than 50 kW.;;Payment without an account~At least one charging point at every site shall accept a contactless payment card and shall not require the driver to hold a registered account or subscription with the operator.;;Penalties~The national authority may impose a daily penalty of up to two per cent of the operator daily turnover for continuing non-compliance after written notice.;;Review~The Commission shall report to Parliament and Council within 24 months of the date of application on grid load, uptake, and whether the thresholds should be raised.",

		"UK/BILL/07|Rent Stability (Private Sector) Bill|UK Parliament|Report stage|A backbencher, seconded by six members of the house (paraphrased)|18 Dec 2026, division open 47 minutes|47|Letting agencies could only raise the rent once during a tenancy and only by published formula, capped at the lower of inflation or seven per cent. Landlords get a route to apply for an above cap increase if they can prove real costs. Tenants would get a written reason for any increase.|A Bill to limit the frequency and amount of rent increases during a periodic tenancy of a dwelling house in the private rented sector, to require written particulars of the basis of any increase, and to establish a tenant support fund funded by a levy on qualifying letting agencies.|One increase per tenancy period~During any period of twelve months a landlord may serve not more than one notice proposing an increase of rent under a periodic assured tenancy.;;The cap~The increase proposed under a notice served under clause 1 shall not exceed the lower of the annual rate of consumer price inflation published in the month preceding the notice, or seven per cent.;;Above cap applications~A landlord may apply to the residential property tribunal for permission to exceed the cap where the landlord demonstrates servicing costs, mortgage rate changes or verified structural works exceeding a threshold set by the regulations.;;Written reason~Every notice must state in writing the basis on which the figure was calculated, in plain language, and a notice which does not do so is void.;;Tenant support fund~Qualifying letting agencies shall pay an annual levy into a tenant support fund administered by the landlord and tenant service, to fund representation in tribunal proceedings.",

		"UN/GA/RES/231|Resolution on Emergency Water Corridors|United Nations|Under general debate|Delegation of a member state, on behalf of a group (paraphrased)|New York, closes with the session|90|During armed conflict, water plants and pipes become a protected corridor that neither side may cut or target, and a monitoring mission would be set up to verify repairs. It is a resolution, so it is politically binding but nobody can be fined under it.|The General Assembly, acting under resolution 377, calls upon all parties to armed conflict to refrain from attacking or cutting water supply and sanitation infrastructure, requests the Secretary General to establish a monitoring mission, and invites voluntary contributions to a repairs facility.|Protection of infrastructure~All parties to armed conflict are called upon to refrain from attacking, cutting or rendering unusable water treatment works, pumping stations and distribution networks serving civilian populations.;;Monitoring mission~Requests the Secretary General to establish, within ninety days, a monitoring mission with authority to verify damage, track repairs and report to the Assembly.;;Repairs facility~Invites Member States and other stakeholders to make voluntary contributions to a water repairs facility, with disbursements made against verified damage reports.;;Reporting~Further requests a report from the Secretary General before the close of the next session on compliance, obstacles and denials of access.",

		"DE/BT/19/442|Digital Identity Wallet Act|Germany|Committee referral|Coalition group in the Bundestag (paraphrased)|Berlin, 22 Jan 2027, division open 5 hours|300|You would be able to prove things about yourself, like age, address or university degree, from an app on your phone, and no one could be forced to use it instead of a physical document. The state publishes the source code and an annual security audit.|Ein Gesetz zur Einführung einer digitalen Identitätsbörse für Bürgerinnen und Bürger, zur Wahlfreiheit zwischen digitalen und physischen Nachweisen und zur Veröffentlichung des Quellcodes sowie jährlicher Sicherheitsprüfungen.|Voluntary and never the only way~No person may be required to present a digital identity credential in place of a physical document issued under existing law, and any authority or private party that accepts the credential shall also accept the physical equivalent.;;Minimum disclosure~A wallet shall be technically capable of disclosing only the single attribute requested, and shall reveal no other attribute of the holder without a separate confirmation.;;Open code and audit~The reference implementation shall be published under an open licence, and a security audit shall be published annually in an non-identifiable summary form.",

		"CB-2026-0007|Community Fridge Networks Act|Citizen drafts|Open for co-signature|Sam Wilder (citizen, drafted on the Bench)|opens now, closes in 25 minutes|25|Every local authority above 50,000 residents would have to host at least one community fridge in a place with food waste outlets nearby, and supermarkets above a certain size would have to offer usable surplus food to that network instead of binning it. Money comes from the existing food waste budget.|A citizen bill requiring local authorities to host community food sharing refrigeration, requiring large food retailers to offer usable surplus to registered redistribution partners, and funding the network from existing food waste prevention budgets.|Duty to host~A local authority with a resident population exceeding 50,000 shall host not fewer than one community refrigeration unit in each ward which contains a food retail outlet of more than 300 square metres.;;Surplus first~A food retailer occupying more than 1,000 square metres shall offer usable surplus food to a registered redistribution partner before disposing of it as waste, and shall keep a monthly record of what was offered and what was collected.;;Small fund~There shall be paid out of money provided by Parliament a community refrigeration fund for electricity costs, safety testing and liability insurance of the units.",

		"EU/2026/0203|AI Transparency in Public Services Regulation|European Union|Trilogue preparation|Liberties and Greens group (paraphrased)|Strasbourg, 09 Feb 2027, division open 24 hours|1440|If a public body uses an algorithm to decide something about you, like benefits, housing or school places, they have to tell you that it was used, tell you the main factors, and give you a human review on request. High risk systems need an outside audit before they are switched on.|This Regulation requires transparency, human review and third party conformity assessment for AI systems used by public authorities for decisions or recommendations concerning natural persons, and establishes a register of such systems.|Duty to inform~Where an AI system is used to decide, or to materially inform a decision concerning, an individual, the authority shall inform that individual in plain language that such a system was used, before the decision takes effect.;;Main factors~The authority shall describe in writing the main inputs and factors used, their relative weight where that is technically meaningful, and the error rate measured in the most recent assessment.;;Human review on request~Any person affected shall be entitled to request review by a natural person competent to overturn the outcome, and that review shall be carried out within thirty days.;;Register~A public register of AI systems used by public authorities shall be maintained, listing purpose, deployment date, assessment body and review dates.",

		"UK/BILL/12|Winter Energy Support (Household Grants) Bill|UK Parliament|Second reading|Opposition front bench, with cross bench support (paraphrased)|Westminster, 15 Dec 2026, division open 13 hours|780|A non repayable grant to every household on the main electricity meter, larger for households who heat with electricity or oil, paid automatically through the supplier rather than by application, and recovered from an energy profits levy over two years.|A Bill to provide winter energy grants to dwelling households, to require payment without application through the relevant supplier, and to fund those grants by an additional levy on qualifying upstream profits.|The grant~The Secretary of State shall pay a winter energy grant in respect of every dwelling in the band defined by regulations, payable to the account of the dwelling's supplier for credit to the household.;;No application~Payment of the grant shall not require an application by the household, and regulations shall require suppliers to identify eligible dwellings from data already held.;;Electric and oil heating~The amount of the grant in respect of a dwelling heated mainly by electricity or by oil shall be not less than double the standard amount.;;Profits levy~The grants shall be funded by an additional levy of thirty-five per cent on qualifying upstream profits, chargeable for two accounting years, with a transition threshold protecting investment commitments already made.",

		"CB-2026-0012|Right to Repair Public Register|Citizen drafts|Open for co-signature|Idris Kaya (citizen, drafted on the Bench)|opens now, closes in 2 days|2880|Manufacturers of phones, laptops, washing machines and boilers would have to publish a repair page for each model, listing spare part prices, how long parts stay available and where you can get it fixed locally, and the whole thing goes into one searchable public register.|A citizen bill requiring publishers of consumer goods to make repair information and spare parts available on published terms, and requiring a single searchable public register of that information.|Publication duty~A manufacturer of a category of goods listed in the schedule shall publish, for each model placed on the market, a repair statement stating the price of listed spare parts, the period during which parts will be supplied, and at least three service providers able to repair the model.;;Register~A public register of repair statements shall be maintained and searchable by model, category and postcode area, and shall be free to access without registration.;;Lead time~Spare parts for the categories in the schedule shall be available to purchase for not less than eight years after the last unit of a model is placed on the market.;;Failure to publish~A manufacturer which fails to publish a repair statement within ninety days of being required to do so commits an offence, and a fine not exceeding two per cent of its worldwide turnover may be imposed on summary conviction.",

		"UN/UNCH/2026/14|Roadmap on Civic Space and Assembly|United Nations|Procedural vote|Office of the High Commissioner (paraphrased)|Geneva, 30 Nov 2026, division open 3 hours|180|Sets out four steps for states to make it safer to protest and to organise: notice rather than permission for marches, a time limit on any ban, a public log of police conditions imposed on assemblies, and an annual review where states explain themselves to each other.|A roadmap comprising four measures on notification based assembly, time limited prohibitions, transparency of imposed conditions, and a periodic peer review of implementation.|Notification not permission~States are encouraged to replace regimes requiring authorisation of a peaceful assembly with a notification procedure which does not permit discretionary refusal.;;Time limited bans~Any prohibition or restriction of an assembly shall be in force for a stated period not exceeding thirty days, and any extension shall be recorded with reasons.;;Public log~States are encouraged to maintain a public record of conditions imposed on notified assemblies, including route changes, time limits and the number of officers deployed.;;Peer review~Requests an annual interactive dialogue at the Council at which states report on implementation and respond to questions from other states."
	};

	public static final String[] LEDGER_ROWS = {		"Helena Voss|Regional Minister for Housing (demo)|We will make it impossible to be evicted without a named reason on paper, that is the bare minimum of decency.|2021-04-12|The named reason requirement in clause 4 would create unacceptable uncertainty for small landlords and we will not be bringing it into force in this round.|2025-11-03|Voss made the promise at a housing federation breakfast while in opposition, and repeated it in a written question in 2022. After entering government she was asked at a committee session whether clause 4 of the successor bill would commence with the rest, and she confirmed it would be held back pending a consultation whose start date was not announced. Both statements are on the public record and neither has been corrected.|https://example.org/demo/voss-2021-breakfast|https://example.org/demo/voss-committee-exchange-2025|verified|4|FL-SEED-1",

		"Marcus Okafor-Diaz|Chair of the Transport Select Committee (demo)|A cap on charging point prices that is not enforced at the pump is a press release, not a policy.|2022-09-30|We concluded that a market led approach with transparent price publishing is proportionate and no price cap is required at this stage.|2025-06-18|As committee chair Okafor-Diaz argued for enforcement at the pump in the inquiry report. Eighteen months later, chairing a different committee, he signed the report that dropped the cap in favour of price publishing only. The inquiry evidence session and the later report are both published, and the wording in the second quote is taken from the report summary rather than a speech.|https://example.org/demo/okafor-diaz-inquiry-evidence|https://example.org/demo/transport-report-summary-2025|verified|3|FL-SEED-2",

		"Ingrid Sollberg|Candidate for City Climate Commissioner (demo)|I will not accept an offset credit for anything planted after 2020, that is greenwashing with a spreadsheet.|2023-02-14|The city tree programme credits 4,100 new plantings since 2022 and we are proud of every one of them.|2025-10-21|During the campaign Sollberg attacked the previous commissioner over credit for new plantings. After losing, she took a role with the programme and reused the exact number of plantings she had called greenwashing twelve months earlier. The campaign quote is from a livestreamed debate, the second from the programme annual review where she is quoted as programme director.|https://example.org/demo/campaign-debate-transcript|https://example.org/demo/tree-programme-review|awaiting review|1|FL-SEED-3",

		"Tomas Renner|Member for the Home Affairs Committee (demo)|Detention without charge for a child is never justified, whatever the age and whatever the paperwork says.|2020-01-27|The amendment as drafted would end the practice for under sixteens immediately and we are not satisfied that the systems are ready for that.|2025-03-05|Renner voted against a private member bill in 2020 on exactly these grounds and said so on the floor. In 2025 he spoke against the same principle in committee, not by defending the practice but by arguing the systems were not ready, which critics called a delay tactic. Both quotes are accurate but the second is a procedural argument, so this pair is flagged as needing a third re-check before anyone treats it as a clean reversal.|https://example.org/demo/renner-2020-speech|https://example.org/demo/home-affairs-committee-2025|awaiting review|2|FL-SEED-4",

		"Priya Nandakumar|Cabinet Secretary for Health (demo)|Every hour a patient waits in an ambulance counts, and we will publish the number whatever it does to the trend line.|2022-11-08|We have moved to reporting the median on the new methodology, which gives a fairer picture of routine activity.|2026-02-19|Nandakumar promised to publish the raw hourly count when appointed. Sixteen months later the department switched its headline figure to a median under a revised methodology, which removed the number she had promised. Both quotes come from official written statements, but the second is about the reporting standard rather than a rejection of counting, so it is a softer flip than the headline suggests.|https://example.org/demo/written-statement-2022|https://example.org/demo/methodology-change-note|verified|3|FL-SEED-5",

		"Klaus Adeyemi-Braun|Shadow Minister for Digital Affairs (demo)|If the source code of the identity wallet is closed we simply will not be able to trust it with people's lives.|2024-05-16|We are calling for the procurement to proceed quickly and will not oppose a closed reference implementation on security grounds.|2026-04-02|Adeyemi-Braun made open code a condition of trust in a shadow front bench statement. Two years later, on a procurement committee, the same office supported proceeding without requiring open code, citing an intelligence view that was not published. The second quote was given to a trade newsletter rather than on the record in the legislature, which is why one reviewer asked for it to be re-checked against the newsletter text itself.|https://example.org/demo/shadow-statement-open-code|https://example.org/demo/procurement-newsletter-quote|awaiting review|0|FL-SEED-6"
	};

	public static int loadBills() {
		int made = 0;
		try {
			for (String line : BILL_ROWS) {
				String[] f = line.split(SEP, -1);
				if (f.length < 10) {
					System.out.println("skipping a broken row, only " + f.length + " fields");
					continue;
				}
				Bill b = new Bill();
				b.ref = f[0].trim();
				b.title = f[1].trim();
				b.issuer = f[2].trim();
				b.stage = f[3].trim();
				b.sponsor = f[4].trim();
				b.deadline = f[5].trim();
				int mins = 60;
				try {
					mins = Integer.parseInt(f[6].trim());
				} catch (NumberFormatException e) {
					System.out.println("bad close time for " + b.ref + ", defaulting to 60 min");
				}
				b.summary = f[7].trim();
				b.original = f[8].trim();
				b.clauses = unpackClauses(f[9].trim());
				b.status = "OPEN";
				b.tabledAt = LgpCore.now();
				b.closesAt = System.currentTimeMillis() + mins * 60000L;
				b.cosignatures = b.citizenBill() ? 1 : 0;
				if (BillStore.byRef(b.ref) == null) {
					BillStore.insert(b);
					made++;
				}
			}
		} catch (LgpExceptions.DbDown e) {
			System.out.println("db problem while loading bills: " + e.getMessage());
		}
		return made;
	}

	public static List<Clause> unpackClauses(String packed) {
		List<Clause> out = new ArrayList<Clause>();
		if (packed == null || packed.isBlank()) {
			return out;
		}
		String[] parts = packed.split(";;");
		int n = 1;
		for (String p : parts) {
			String s = p.trim();
			if (s.isEmpty()) {
				continue;
			}
			int tilde = s.indexOf('~');
			String head;
			String text;
			if (tilde > 0) {
				head = s.substring(0, tilde).trim();
				text = s.substring(tilde + 1).trim();
			} else {
				head = "Clause " + n;
				text = s;
			}
			out.add(new Clause(n++, head, text));
		}
		return out;
	}

	public static int loadLedger() {
		int made = 0;
		for (String line : LEDGER_ROWS) {
			String[] f = line.split(SEP, -1);
			if (f.length < 11) {
				System.out.println("skipping a broken ledger row, only " + f.length + " fields");
				continue;
			}
			LedgerEntry e = new LedgerEntry();
			e.person = f[0].trim();
			e.office = f[1].trim();
			e.thenQuote = f[2].trim();
			e.thenDate = f[3].trim();
			e.nowQuote = f[4].trim();
			e.nowDate = f[5].trim();
			e.context = f[6].trim();
			e.srcThen = f[7].trim();
			e.srcNow = f[8].trim();
			e.status = f[9].trim();
			try {
				e.rechecks = Integer.parseInt(f[10].trim());
			} catch (NumberFormatException e1) {
				e.rechecks = 0;
			}
			e.ref = f.length > 11 ? f[11].trim() : "";
			e.createdAt = LgpCore.now();
			if (e.ref == null || e.ref.isBlank()) {
				e.ref = "FL-SEED-" + (made + 1);
			}
			try {
				LedgerStore.insert(e);
				made++;
			} catch (LgpExceptions.DbDown db) {

				System.out.println("ledger row " + e.ref + " skipped: " + db.getMessage());
			}
		}
		return made;
	}

	public static void seedUsers() {
		if (UserStore.byName("admin") == null) {
			UserStore.insert("admin", "Floor Admin", "Chair (admin)", LgpCore.now(), true);
		}
		String[][] people = { { "rhea", "Rhea Menon", "Delegate for Kerala" },
				{ "ade", "Ade Bakare", "Delegate for Lagos" }, { "mira", "Mira Solberg", "Delegate for Oslo" },
				{ "jon", "Jonas Weber", "Delegate for Saxony" }, { "toma", "Toma Ferreira", "Delegate for Portugal" },
				{ "sam", "Sam Wilder", "Night-shift nurse" }, { "idris", "Idris Kaya", "Small shop owner" } };
		for (String[] p : people) {
			if (UserStore.byName(p[0]) == null) {
				UserStore.insert(p[0], p[1], p[2], LgpCore.now(), false);
			}
		}
	}

	public static void seedActivity() {
		Random r = new Random(7);
		List<Bill> bills = BillStore.openOnes();
		List<User> users = UserStore.all();
		if (bills.isEmpty() || users.isEmpty()) {
			return;
		}
		String[] forLines = { "The clause is tighter than the press release. Voting with the text in front of me.",
				"Cost lands on households that cannot absorb it. Nay.",
				"Not perfect but doing nothing is also a decision.",
				"Waiting for the enforcement clause to be fixed before I call this good." };
		for (Bill b : bills) {
			int voters = 3 + r.nextInt(users.size());
			for (int i = 0; i < voters; i++) {
				User u = users.get(r.nextInt(users.size()));
				DivisionStore.castVote(b.id, u.id, r.nextBoolean() ? "AYE" : "NAY", LgpCore.now());
			}
			int c = 1 + r.nextInt(2);
			for (int i = 0; i < c; i++) {
				User u = users.get(r.nextInt(users.size()));
				DivisionStore.addComment("BILL", b.id, u.id, u.displayName, u.nameForDebate(),
						forLines[r.nextInt(forLines.length)], LgpCore.now());
			}
		}
		Bill first = BillStore.byId(bills.get(0).id);
		if (first.clauseCount() > 1) {
			Clause c2 = first.clauses.get(1);
			long amt = DivisionStore.addAmendment(first.id, c2.no,
					"Delete \"without requiring the driver to hold a registered account\" and substitute \"without requiring any pre-existing contract, and additionally accept cash equivalent tender\".",
					"Millions of people are unbanked or recently arrived and cannot open an account at a forecourt. The clause as drafted quietly excludes them from the whole regulation.",
					users.get(0).id, users.get(0).displayName, LgpCore.now());
			if (users.size() > 3) {
				DivisionStore.second(amt, users.get(1).id);
				DivisionStore.second(amt, users.get(2).id);
			}
		}
	}
}
