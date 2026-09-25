package lgp.model;

import java.util.ArrayList;
import java.util.List;

public class Bill extends Debatable implements Searchable {

	public long id;
	public String ref;
	public String title;
	public String issuer;
	public String stage;
	public String sponsor;
	public String deadline;
	public String summary;
	public String original;
	public String status;
	public String tabledAt;
	public long closesAt;
	public int cosignatures;
	public String origin = "seed";
	public List<Clause> clauses = new ArrayList<Clause>();

	public boolean statusOpen() {
		return "OPEN".equalsIgnoreCase(status);
	}

	public boolean citizenBill() {
		return ref != null && ref.startsWith("CB-");
	}

	public int clauseCount() {
		return clauses.size();
	}

	public long secondsLeft() {
		long s = (closesAt - System.currentTimeMillis()) / 1000;
		if (s < 0) {
			return 0;
		}
		return s;
	}

	public String clockLine() {
		if (!statusOpen()) {
			return status;
		}
		long t = secondsLeft();
		long dd = t / 86400;
		long hh = (t % 86400) / 3600;
		long mm = (t % 3600) / 60;
		long ss = t % 60;
		if (dd >= 1) {
			return String.format("closes in %dd %02dh", dd, hh);
		}
		if (hh >= 1) {
			return String.format("closes in %dh %02dm", hh, mm);
		}
		return String.format("closes in %02d:%02d", mm, ss);
	}

	@Override
	public boolean matches(String needle) {
		String n = needle.toLowerCase();
		return title.toLowerCase().contains(n) || ref.toLowerCase().contains(n)
				|| summary.toLowerCase().contains(n) || sponsor.toLowerCase().contains(n);
	}

	@Override
	public String debatableRef() {
		return ref;
	}

	@Override
	public String debatableTitle() {
		return title;
	}

	@Override
	public String debatableKind() {
		return "BILL";
	}

	@Override
	public long debatableId() {
		return id;
	}
}
