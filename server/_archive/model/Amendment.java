package lgp.model;

public class Amendment {

	public long id;
	public long billId;
	public String billRef;
	public int clauseNo;
	public String wording;
	public String rationale;
	public long proposerId;
	public String proposerName;
	public int seconds;
	public String status;
	public String createdAt;

	public String where() {
		if (clauseNo <= 0) {
			return "whole bill";
		}
		return "clause " + clauseNo;
	}

	public String show() {
		return "#" + id + " [" + where() + "] " + wording + "  -- " + proposerName
				+ " | seconded " + seconds + " time(s) | " + status;
	}
}
