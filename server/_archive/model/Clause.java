package lgp.model;

public class Clause {

	public long billId;
	public int no;
	public String heading;
	public String text;

	public Clause(int no, String heading, String text) {
		this.no = no;
		this.heading = heading;
		this.text = text;
	}

	public String render() {
		return "Clause " + no + " - " + heading;
	}

	public String firstWords(int n) {
		if (text == null) {
			return "";
		}
		if (text.length() <= n) {
			return text;
		}
		return text.substring(0, n) + "...";
	}
}
