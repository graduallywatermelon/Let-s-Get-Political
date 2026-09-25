package lgp.io;

import java.io.*;
import java.util.*;
import lgp.model.*;
import lgp.logic.LgpCore;
import lgp.logic.LgpExceptions;

public class SessionLog {

	public static void appendLog(File f, String line) {
		try (FileWriter fw = new FileWriter(f, true)) {
			fw.write(LgpCore.now() + " :: " + line + System.lineSeparator());
		} catch (IOException e) {
			System.out.println("could not write session log (" + e.getMessage() + ")");
		}
	}

	public static void writeBoardSql(File f, List<Bill> bills) {
		try {
			File parent = f.getParentFile();
			if (parent != null) {
				parent.mkdirs();
			}
			try (PrintWriter pw = new PrintWriter(new BufferedWriter(new FileWriter(f)))) {
				pw.println("-- board export from LET'S GET POLITICAL at " + LgpCore.now());
				pw.println("-- load it back with:  mysql -u root -p " + Env.get("DB_NAME", "lgp") + " < "
						+ f.getName());
				pw.println("-- everything below is invented demo data for a class project");
				for (Bill b : bills) {
					pw.println("insert into bills(ref,title,issuer,stage,sponsor,deadline,summary,original,status,tabled_at,closes_at,cosignatures) values("
							+ q(b.ref) + "," + q(b.title) + "," + q(b.issuer) + "," + q(b.stage) + "," + q(b.sponsor)
							+ "," + q(b.deadline) + "," + q(b.summary) + "," + q(b.original) + "," + q(b.status)
							+ "," + q(b.tabledAt) + "," + b.closesAt + "," + b.cosignatures + ");");
					for (Clause c : b.clauses) {
						pw.println("insert into clauses(bill_id,clause_no,heading,text) values("
								+ "(select id from bills where ref=" + q(b.ref) + ")," + c.no + "," + q(c.heading)
								+ "," + q(c.text) + ");");
					}
				}
			}
		} catch (IOException e) {
			throw new LgpExceptions.LgpError("could not write the export file " + f + " : " + e.getMessage(), e);
		}
	}

	private static String q(String s) {
		if (s == null) {
			return "null";
		}
		return "'" + s.replace("\\", "\\\\").replace("'", "''").replace("\r", " ").replace("\n", " ") + "'";
	}

	public static void writeDebate(File f, Bill b, List<Comment> comments) {
		try {
			File parent = f.getParentFile();
			if (parent != null) {
				parent.mkdirs();
			}
			try (PrintWriter pw = new PrintWriter(new BufferedWriter(new FileWriter(f)))) {
				pw.println("DEBATE EXPORT - " + b.ref + " - " + b.title);
				pw.println("exported at " + LgpCore.now() + " | " + comments.size() + " interventions");
				pw.println("stage: " + b.stage + " | status: " + b.status + " | deadline: " + b.deadline);
				pw.println("------------------------------------------------------------");
				for (Comment c : comments) {
					pw.println(c.render());
				}
			}
		} catch (IOException e) {
			throw new LgpExceptions.LgpError("could not write debate file " + f, e);
		}
	}
}
