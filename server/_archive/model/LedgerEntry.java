package lgp.model;

import lgp.model.Debatable;

public class LedgerEntry extends Debatable implements Searchable {

	public long id;
	public String ref;
	public String person;
	public String office;
	public String thenQuote;
	public String thenDate;
	public String nowQuote;
	public String nowDate;
	public String context;
	public String srcThen;
	public String srcNow;
	public String status;
	public int rechecks;
	public String createdAt;
	public String origin = "seed";
	public String org;
	public String srcThenLabel;
	public String srcNowLabel;

	public boolean verified() {
		return "verified".equalsIgnoreCase(status);
	}

	public String flipLine() {
		return person + " (" + office + ")";
	}

	@Override
	public String debatableRef() {
		return ref;
	}

	@Override
	public String debatableTitle() {
		return "Then vs now: " + person;
	}

	@Override
	public String debatableKind() {
		return "LEDGER";
	}

	@Override
	public long debatableId() {
		return id;
	}

	@Override
	public boolean matches(String needle) {
		String n = needle.toLowerCase();
		return person.toLowerCase().contains(n) || office.toLowerCase().contains(n)
				|| thenQuote.toLowerCase().contains(n) || nowQuote.toLowerCase().contains(n)
				|| ref.toLowerCase().contains(n);
	}
}
