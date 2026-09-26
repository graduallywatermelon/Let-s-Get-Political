package lgp.ui;

import java.io.File;
import java.util.*;
import java.util.stream.*;
import lgp.db.*;
import lgp.io.SessionLog;
import lgp.logic.*;
import lgp.logic.LgpExceptions.*;
import lgp.model.*;

public class BillsMenu {

	private LgpCore core;
	private User me;

	private String issuer = "ALL";
	private String needle = "";
	private String mode = "all";

	public BillsMenu(LgpCore core, User me) {
		this.core = core;
		this.me = me;
	}

	public void run() {
		while (true) {
			List<Bill> list = core.searchBills(issuer, needle, mode);
			Cli.clear();
			Cli.head("the floor");
			System.out.println("filter: " + issuer + " / " + mode + (needle.isBlank() ? "" : " / \"" + needle + "\""));
			System.out.println(core.nextCloseLine());
			System.out.println("");
			if (list.isEmpty()) {
				Cli.warn("nothing matches that. press 7 to clear the filters");
			} else {
				table(list);
			}
			System.out.println("");
			Cli.menu("1  open a bill", "2  filter by issuing body", "3  search", "4  open divisions only",
					"5  closing inside " + (LgpCore.SOON_SECONDS / 60) + " min", "6  citizen drafts",
					"7  clear filters", "0  back");
			int c = Cli.choice(" floor > ", 7);
			if (c == 0) {
				return;
			}
			try {
				if (c == 1) {
					if (list.isEmpty()) {
						Cli.bad("there is nothing listed to open");
						Cli.pause();
						continue;
					}
					int idx = Cli.choice(" bill number (0 back) : ", list.size());
					if (idx > 0) {
						open(list.get(idx - 1));
					}
				} else if (c == 2) {
					pickIssuer();
				} else if (c == 3) {
					needle = Cli.ask(" search for : ");
				} else if (c == 4) {
					mode = "open";
				} else if (c == 5) {
					mode = "soon";
				} else if (c == 6) {
					mode = "citizen";
				} else if (c == 7) {
					issuer = "ALL";
					needle = "";
					mode = "all";
				}
			} catch (LgpError e) {
				Cli.bad(e.getMessage());
				Cli.pause();
			}
		}
	}

	private void pickIssuer() {
		List<String> bodies = core.issuerChoices();
		Cli.head("ISSUING BODY");
		System.out.println(" 0 ALL");
		int i = 1;
		for (String s : bodies) {
			System.out.println(" " + i + " " + s);
			i++;
		}
		int c = Cli.choice(" pick : ", bodies.size());
		if (c == 0) {
			issuer = "ALL";
		} else {
			issuer = bodies.get(c - 1);
		}
	}

	private void table(List<Bill> list) {
		int refW = 16;
		int bodyW = 14;
		int stageW = 13;
		int clockW = 17;
		int titleW = Math.max(14, Cli.W - (3 + refW + bodyW + stageW + clockW));
		System.out.println(Cli.padR("#", 3) + Cli.padR("REF", refW) + Cli.padR("TITLE", titleW)
				+ Cli.padR("BODY", bodyW) + Cli.padR("STAGE", stageW) + "CLOCK");
		Cli.rule('-', 3 + refW + titleW + bodyW + stageW + clockW);
		int n = 1;
		for (Bill b : list) {
			String clock = b.statusOpen() ? b.clockLine() : b.status;
			System.out.println(Cli.padR(String.valueOf(n), 3) + Cli.padR(Cli.cut(b.ref, refW), refW)
					+ Cli.padR(Cli.cut(b.title, titleW - 1), titleW) + Cli.padR(Cli.cut(b.issuer, bodyW - 1), bodyW)
					+ Cli.padR(Cli.cut(b.stage, stageW - 1), stageW) + Cli.cut(clock, clockW));
			n++;
		}
	}

	private void open(Bill bill) {
		while (true) {
			Bill b = BillStore.byId(bill.id);
			if (b == null) {
				Cli.bad("that bill is gone from the board");
				return;
			}
			LgpCore.Tally t = core.tally(b.id);
			Vote mine = DivisionStore.voteOf(b.id, me.id);
			Cli.clear();
			Cli.head(b.ref + "   " + b.title);
			System.out.println(b.issuer + "  |  " + b.stage + "  |  " + b.clauseCount() + " clauses  |  "
					+ (b.statusOpen() ? b.clockLine() : b.status));
			System.out.println(t.line() + "  |  your vote: "
					+ (mine == null ? "not cast" : mine.choice + " (changeable while open)"));
			if (b.citizenBill()) {
				System.out.println("citizen bill - " + b.cosignatures + " co-signature(s)");
			}
			System.out.println("sponsor: " + Cli.cut(b.sponsor, 52) + "  |  deadline: " + b.deadline);
			Cli.menu("1  summary", "2  clauses", "3  text as tabled", "4  vote aye", "5  vote nay", "6  breakdown",
					"7  debate", "8  amendments", "9  co-sign", "0  back");
			int c = Cli.choice(" bill > ", 9);
			try {
				if (c == 0) {
					return;
				} else if (c == 1) {
					summaryPage(b);
				} else if (c == 2) {
					clausePage(b);
				} else if (c == 3) {
					originalPage(b);
				} else if (c == 4 || c == 5) {
					castVote(b, c == 4 ? "AYE" : "NAY");
				} else if (c == 6) {
					breakdown(b);
				} else if (c == 7) {
					debate(b);
				} else if (c == 8) {
					amendments(b);
				} else if (c == 9) {
					cosign(b);
				}
			} catch (DivisionClosedException e) {
				Cli.bad(e.getMessage());
				Cli.pause();
			} catch (ValidationException e) {
				Cli.bad(e.getMessage());
				Cli.pause();
			} catch (NotAllowedException e) {
				Cli.bad(e.getMessage());
				Cli.pause();
			} catch (NotFoundException e) {
				Cli.bad(e.getMessage());
				Cli.pause();
			} catch (LgpError e) {
				Cli.bad("something went wrong: " + e.getMessage());
				Cli.pause();
			}
		}
	}

	private void summaryPage(Bill b) {
		Cli.clear();
		Cli.head("what it does, plainly");
		for (String s : Cli.wrap(b.summary, 76)) {
			System.out.println("  " + s);
		}
		System.out.println("");
		Cli.block("stage and stakes",
				"Issued by " + b.issuer + ", currently at " + b.stage + ", sponsored by " + b.sponsor
						+ ". Stated deadline is " + b.deadline + ". The division on the board " + b.clockLine() + ".");
		Cli.pause();
	}

	private void clausePage(Bill b) {
		Cli.clear();
		Cli.head("clauses - " + b.ref);
		if (b.clauses.isEmpty()) {
			Cli.warn("no clauses stored for this bill");
		}
		for (Clause c : b.clauses) {
			System.out.println("");
			System.out.println(" " + c.render());
			for (String s : Cli.wrap(c.text, 72)) {
				System.out.println("    " + s);
			}
		}
		System.out.println("");
		Cli.pause();
	}

	private void originalPage(Bill b) {
		Cli.clear();
		System.out.println("                      " + b.ref);
		System.out.println("                    " + b.title);
		System.out.println("        original text as tabled - not a summary");
		Cli.rule('=', 78);
		List<String> lines = new ArrayList<String>();
		lines.add("");
		lines.add("  " + b.issuer.toUpperCase());
		lines.add("  Stage: " + b.stage + "      Sponsor: " + b.sponsor);
		lines.add("  Deadline for consideration: " + b.deadline);
		lines.add("");
		lines.add("  Preamble");
		for (String s : Cli.wrap(b.original, 72)) {
			lines.add("    " + s);
		}
		lines.add("");
		lines.add("  Operative clauses as tabled:");
		for (Clause c : b.clauses) {
			lines.add("    " + c.render() + ": " + c.text);
			lines.add("");
		}
		lines.add("  ---- end of text as tabled ----");
		Cli.pager(lines);
		Cli.pause();
	}

	private void castVote(Bill b, String choice) {
		String sure = Cli.ask(" vote " + choice.toUpperCase() + " on " + b.ref + " ? (y/N) : ");
		if (!sure.equalsIgnoreCase("y")) {
			Cli.warn("no vote recorded");
			return;
		}
		core.vote(b, me, choice);
		LgpCore.Tally t = core.tally(b.id);
		Cli.good("your vote is " + choice + ". Live split right now: " + t.line());
		Cli.say(" " + Cli.bar(t.ayePct, 40) + " aye");
		SessionLog.appendLog(new File("out/session.log"),
				me.username + " voted " + choice + " on " + b.ref + " -> " + t.line());
		Cli.pause();
	}

	private void breakdown(Bill b) {
		Cli.clear();
		Cli.head("division breakdown - " + b.ref);
		LgpCore.Tally t = core.tally(b.id);
		System.out.println(" " + t.line());
		System.out.println(" " + Cli.bar(t.ayePct, 44) + " AYE");
		System.out.println(" " + Cli.bar(100 - t.ayePct, 44) + " NAY");
		List<Vote> votes = DivisionStore.votesFor(b.id);
		if (votes.isEmpty()) {
			Cli.warn("nobody has walked into the lobby yet");
			Cli.pause();
			return;
		}
		Map<Boolean, List<Vote>> split = votes.stream()
				.collect(Collectors.partitioningBy(v -> v.isAye()));
		System.out.println("");
		System.out.println(" AYE (" + split.get(Boolean.TRUE).size() + ")");
		for (Vote v : split.get(Boolean.TRUE)) {
			System.out.println("   " + v.username + " at " + v.castAt);
		}
		System.out.println(" NAY (" + split.get(Boolean.FALSE).size() + ")");
		for (Vote v : split.get(Boolean.FALSE)) {
			System.out.println("   " + v.username + " at " + v.castAt);
		}
		Cli.pause();
	}

	private void cosign(Bill b) {
		if (!b.citizenBill()) {
			throw new NotAllowedException(
					"Only citizen bills from the Draft Bench are open for co-signature. This one came from "
							+ b.issuer + ".");
		}
		BillStore.cosign(b.id);
		Bill fresh = BillStore.byId(b.id);
		Cli.good("you co-signed " + b.ref + ". Signatures now: " + fresh.cosignatures);
		Cli.pause();
	}

	private void debate(Bill b) {
		while (true) {
			Cli.clear();
			Cli.head("debate - " + b.debatableRef());
			List<Comment> cs = core.debateOf(b);
			System.out.println(b.standingNote());
			System.out.println("");
			if (cs.isEmpty()) {
				Cli.warn("the floor is empty for this bill. say something");
			}
			List<String> lines = new ArrayList<String>();
			for (Comment c : cs) {
				for (String s : Cli.wrap(c.render(), 76)) {
					lines.add(s);
				}
				lines.add("");
			}
			Cli.pager(lines);
			Cli.menu("1  enter the debate", "0  back");
			int c = Cli.choice(" debate > ", 1);
			if (c == 0) {
				return;
			}
			speakTo(core, me, b);
		}
	}

	public static void speakTo(LgpCore core, User me, Debatable d) {
		String standing = Cli.ask(" stand under a name, e.g. Delegate for Portugal (ENTER = A citizen) : ");
		String body = Cli.askBlock(" your intervention (max " + LgpCore.MAX_COMMENT + " chars). Type END when done:",
				"END");
		try {
			core.speak(d, me, standing, body);
			Cli.good("posted to the debate.");
			SessionLog.appendLog(new File("out/session.log"),
					me.username + " spoke on " + d.debatableRef() + ": " + Cli.cut(body, 60));
		} catch (ValidationException e) {
			Cli.bad(e.getMessage());
		} catch (LgpError e) {
			Cli.bad("could not post: " + e.getMessage());
		}
		Cli.pause();
	}

	private void amendments(Bill b) {
		while (true) {
			Cli.clear();
			Cli.head("amendments - " + b.ref);
			List<Amendment> ams = DivisionStore.amendmentsFor(b.id);
			if (ams.isEmpty()) {
				Cli.warn("no amendments tabled against this bill yet");
			} else {
				for (Amendment a : ams) {
					System.out.println("");
					System.out.println(" #" + a.id + " against " + a.where() + " - tabled by " + a.proposerName
							+ " at " + a.createdAt);
					for (String s : Cli.wrap(a.wording, 72)) {
						System.out.println("     " + s);
					}
					System.out.println(" rationale:");
					for (String s : Cli.wrap(a.rationale, 70)) {
						System.out.println("     " + s);
					}
					String need = a.seconds >= LgpCore.SECONDERS_NEEDED ? "ready to vote"
							: (LgpCore.SECONDERS_NEEDED - a.seconds) + " more second(s) needed";
					System.out.println(" seconded " + a.seconds + "/" + LgpCore.SECONDERS_NEEDED + " (" + need
							+ ") | status: " + a.status
							+ (DivisionStore.hasSeconded(a.id, me.id) ? " | you seconded this" : ""));
				}
			}
			Cli.menu("1  propose an amendment", "2  second one", "3  withdraw my second", "0  back");
			int c = Cli.choice(" amendments > ", 3);
			if (c == 0) {
				return;
			}
			if (c == 1) {
				propose(b);
			} else if (c == 2 || c == 3) {
				secondFlow(b, c == 2);
			}
		}
	}

	private void propose(Bill b) {
		System.out.println(" your bill currently has " + b.clauseCount() + " clause(s). Use 0 to hit the whole bill.");
		int clauseNo = Cli.choice(" which clause does it bite on (0 = whole bill) : ", b.clauseCount());
		String wording = Cli.askBlock(" drafting wording (Delete / Insert / Substitute / Amend). END when done:",
				"END");
		String rationale = Cli.askBlock(" why? (25+ chars, this is what people second). END when done:", "END");
		try {
			long id = core.proposeAmendment(b, me, clauseNo, wording, rationale);
			Cli.good("amendment #" + id + " tabled against " + b.ref + ". Now go and find someone to second it.");
			SessionLog.appendLog(new File("out/session.log"),
					me.username + " proposed amendment #" + id + " on " + b.ref);
		} catch (ValidationException | DivisionClosedException e) {
			Cli.bad(e.getMessage());
		} catch (LgpError e) {
			Cli.bad("could not table the amendment: " + e.getMessage());
		}
		Cli.pause();
	}

	private void secondFlow(Bill b, boolean doSecond) {
		List<Amendment> ams = DivisionStore.amendmentsFor(b.id);
		if (ams.isEmpty()) {
			Cli.bad("nothing to second");
			Cli.pause();
			return;
		}
		long id = Cli.pickId(" the # number of the amendment shown above (0 back) : ");
		if (id <= 0) {
			return;
		}
		Amendment a = DivisionStore.amendmentById(id);
		if (a == null || a.billId != b.id) {
			throw new NotFoundException("there is no amendment #" + id + " on " + b.ref);
		}
		if (doSecond) {
			int n = core.secondAmendment(a, me);
			Cli.good("seconded. " + n + "/" + LgpCore.SECONDERS_NEEDED + " now on the record");
		} else {
			int n = core.unsecondAmendment(a, me);
			Cli.warn("your second is withdrawn. " + n + "/" + LgpCore.SECONDERS_NEEDED + " remain");
		}
		SessionLog.appendLog(new File("out/session.log"),
				(me.username + (doSecond ? " seconded" : " un-seconded") + " amendment #" + a.id));
		Cli.pause();
	}
}
