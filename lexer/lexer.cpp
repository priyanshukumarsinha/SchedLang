#include"lexer.h"
#include<cctype>
#include<stdexcept>

Lexer::Lexer(const std::string& input){
    this->src = input;
    this->pos = 0;
    this->line = 1;
    this->col = 1;
}

Token Lexer::peek(int lookAhead){
    // Keep generating tokens until we have enough, or we hit EOF
    while((int)buffer.size() <= lookAhead){
        // nextToken() would hand back the token that is already waiting in the buffer
        buffer.push_back(readToken());
        if(buffer.back().type == TokenType::EOF_TOKEN) break;
    }
    // past the end of the file there is only EOF
    return lookAhead < (int)buffer.size() ? buffer[lookAhead] : buffer.back();
}

char Lexer::peekChar(int ahead=0){
    if(pos+ahead >= src.size()) return '\0';
    return src[pos+ahead];
}

char Lexer::advance(){
    if(pos>=src.size()) return '\0';
    if(src[pos] == '\n'){
        line++;
        col = 1;
    }
    else{
        col++;
    }
    return src[pos++];

    // we can also return current value here
    // null if pos>=src.size()
    // else src[pos]
}

void Lexer::skipWhitespaceAndComments(){
    while(pos<src.size()){
        char c = peekChar();
        // get the current character, since ahead = 0
        
        // isspace() function to check whitespace
        if(isspace((unsigned char)c)){
            // we need to move forward
            // but here its not as easy as a pos++
            // here we also need to move col and line
            // so we will make a function for advancing advance()
            advance();
            continue;
        }
        // for comments : comments start with #
        if(c == '#'){
            advance();
            while(pos<src.size() && src[pos]!='\n'){
                advance();
            }
            continue;
        }

        // break when anything other than space or comments is found
        break;

    }
}

Token Lexer::lexIdentifierOrKeyword(){
    size_t startLine = line, startCol = col;
    std::string value;
    while(isalnum((unsigned char)peekChar()) || peekChar() == '_'){
        value += advance();
    }

    // now lets make a token
    Token tok;
    tok.line = startLine;
    tok.col = startCol;
    tok.lexeme = value;
    
    // now check for keywords
    if (value == "task"){
        tok.type = TokenType::KW_TASK;
    }
    else if(value == "deadline"){
        tok.type = TokenType::KW_DEADLINE;
    }
    else if(value == "priority"){
        tok.type = TokenType::KW_PRIORITY;
    }
    else if(value == "duration"){
        tok.type = TokenType::KW_DURATION;
    }
    else if(value == "period"){
        tok.type = TokenType::KW_PERIOD;
    }
    else if(value == "start"){
        tok.type = TokenType::KW_START;
    }
    else{
        // it must be an identifier
        tok.type = TokenType::IDENT;
    }

    return tok;

}

static const int MAX_NUMBER = 1000000;

Token Lexer::lexNumber(){
    size_t startline=line, startCol=col;
    std::string value;
    while(isdigit((unsigned char)peekChar())){
        // we don't need to check for eof here
        // its already checked inside peekChar()
        value+=advance();
    }

    Token tok;
    tok.line = startline;
    tok.col = startCol;
    // leaves room to add a start, a deadline and a duration without overflowing an int
    if(value.size() > 9 || std::stoi(value) > MAX_NUMBER){
        throw std::runtime_error("Number too large at line " + std::to_string(startline) + ":" + std::to_string(startCol) + ", the largest is " + std::to_string(MAX_NUMBER));
    }
    tok.intVal = std::stoi(value);
    tok.lexeme = value;
    tok.type = TokenType::INT;

    return tok;

}

Token Lexer::nextToken(){
    // A recursive descent parser works by trying to match grammar rules one token at a time.
    // Sometimes, to decide which rule to apply, the parser must see more than one token ahead.
    // Example:
    // When parsing propertyStmt, the parser looks at the first token to decide:
    // 'priority' → parse a priority statement
    // 'deadline' → parse a deadline statement
    // something else → stop parsing the task body
    // hence we need the buffer array which processes all the tokens till the lookahead
    // this array only stores the tokens which are yet not been given to the parser
    // this helps in resolving or matching the grammar
    // because some grammars are ambiguous unless you look 1 or 2 tokens ahead
    if(!buffer.empty()){
        Token t = buffer.front();
        buffer.erase(buffer.begin());
        return t;
    }
    return readToken();
}

// Always reads from the text, never from the buffer
Token Lexer::readToken(){
    // now if we don't have already processed tokens
    // Lets process them then

    // 1. skip whitespaces and comments
    skipWhitespaceAndComments();
    // 2. if EOF return EOF_TOKEN
    if(pos>=src.size()){
        // this means we reached EOF
        Token eof;
        eof.type = TokenType::EOF_TOKEN;
        eof.line = line;
        eof.col = col;
        return eof;
    }

    char c = peekChar();
    // now it could either be an identifier or an iteger
    // based on start
    if(isalpha((unsigned char)c)) return lexIdentifierOrKeyword();
    if(isdigit((unsigned char)c)) return lexNumber();

    // at last we check for symbols and errors (unwanted symbols)
    int startLine = line, startCol = col;
    Token tok;
    tok.line = startLine;
    tok.col = startCol;
    tok.lexeme = advance();
    // letters such as é take more than one byte, so keep the bytes together for the error message
    while((peekChar() & 0xC0) == 0x80) tok.lexeme += src[pos++];

    switch (c) {
        case '=': tok.type = TokenType::EQ; break;
        case ';': tok.type = TokenType::SEMI; break;
        case '{': tok.type = TokenType::LBRACE; break;
        case '}': tok.type = TokenType::RBRACE; break;
        default: tok.type = TokenType::UNKNOWN; break;
    }
    return tok;
}
